"""Bounded, optional DashScope image editing for the local WebAR preview."""
import base64
import binascii
import io
import ipaddress
import json
import os
from pathlib import Path
import re
import threading
import time
from urllib.parse import urlsplit

import requests
from PIL import Image

SCENES = {
    "xiangbishan": "将象鼻山山体本身画成一头圆润可爱、垂鼻饮水的大象。保留山脊的走势和水月洞的负形，"
                  "洞口就是象鼻与前腿之间的空隙。若原画已有象形轮廓或叠加模型，将它融合成同一头象。不要另加一只象。",
    "jiumahuashan": "将九马画山的整面岩壁变成一幅可爱的九马群像。沿原有岩纹和山脊画出九匹神态各异的小马，"
                   "让鬃毛、石纹与云雾自然相接，保留岩壁外形。将已有的马形叠图融入同一群像。"
}
STYLES = {
    "storybook": "柔和暖光的手绘动画绘本，松石绿和杏黄色，蓬松云朵与细腻纸纹，清透的金色水面。",
    "ink": "青绿山水水彩动画，石青石绿、淡金勾线，薄雾留白，渗化的水彩边缘与层叠远峰。",
    "clay": "精致的软陶定格动画，圆润造型、手作纹理、微缩布景、柔和漫射光与浅景深。"
}
MAX_BODY = 6 * 1024 * 1024
MAX_RESULT = 20 * 1024 * 1024


class PostcardError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def aliyun_request(method, url, **kwargs):
    """Optional per-process DNS for a local proxy returning synthetic addresses."""
    if os.environ.get("POSTCARD_ALIDNS") != "1":
        return getattr(requests, method)(url, **kwargs)
    target = urlsplit(url)
    host = target.hostname or ""
    if target.scheme != "https" or not host.endswith((".aliyuncs.com", ".aliyuncs.com.cn")):
        raise PostcardError("百炼服务地址无效", 502)
    # Only the hostname goes to DNS, never the request path, query or key.
    dns = requests.get("https://dns.alidns.com/resolve", params={"name": host, "type": "A"},
                       headers={"Accept": "application/dns-json"}, timeout=(5, 7), allow_redirects=False)
    dns.raise_for_status()
    addresses = (ipaddress.IPv4Address(item["data"]) for item in dns.json().get("Answer", [])
                 if item.get("type") == 1)
    address = next((ip for ip in addresses if ip.is_global), None)
    if address is None:
        raise PostcardError("暂时无法解析百炼服务域名", 502)

    class VerifiedHost(requests.adapters.HTTPAdapter):
        def init_poolmanager(self, *args, **options):
            super().init_poolmanager(*args, server_hostname=host, assert_hostname=host, **options)

    # Keep the original SNI, certificate identity and Host. Never follow redirects.
    with requests.Session() as client:
        client.trust_env = False
        client.mount("https://", VerifiedHost())
        headers = {**kwargs.pop("headers", {}), "Host": host}
        return client.request(method, target._replace(netloc=str(address)).geturl(),
                              headers=headers, **kwargs)


def configuration():
    # Local secrets stay outside the HTTP root and Git. Never log values.
    path = Path(__file__).resolve().parent.parent / ".env.local"
    config = {}
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            name, sep, value = line.partition("=")
            if sep and not name.strip().startswith("#"):
                config[name.strip()] = value.strip().strip("\"'")
    return {**config, **os.environ}


def validate_image(data):
    try:
        with Image.open(io.BytesIO(data)) as pic:
            if pic.format not in ("JPEG", "PNG", "WEBP") or max(pic.size) > 4096 or min(pic.size) < 32:
                raise ValueError
            pic.verify()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise PostcardError("图片无效或尺寸不合适") from exc


def build_request(body, model):
    if not isinstance(body, dict) or body.get("consent") is not True:
        raise PostcardError("请先确认上传照片")
    spot, style, image = (body.get(k) for k in ("spot", "style", "image"))
    if not all(isinstance(v, str) for v in (spot, style, image)) or spot not in SCENES or style not in STYLES:
        raise PostcardError("请检查景点与画风")
    if not image.startswith("data:image/jpeg;base64,"):
        raise PostcardError("需要一张 JPEG 照片")
    try:
        data = base64.b64decode(image.split(",", 1)[1], validate=True)
    except (binascii.Error, ValueError) as exc:
        raise PostcardError("无法读取照片") from exc
    if not data.startswith(b"\xff\xd8"):
        raise PostcardError("照片格式不正确")
    validate_image(data)
    prompt = ("按原照构图编辑整幅照片，保留原始宽高比、视角、主体位置和地貌特征。" + SCENES[spot] +
              "将江面、天空、植被、船只和远山统一重绘为同一动画风格。" + STYLES[style] +
              "若有自拍或合影，保留每个人的位置、人数、姿势、发型、服饰、年龄特征和表情，"
              "将人物也画成同画风的可爱角色，面部清晰，不能让山体遮挡人物。无人物时不要添加人物。"
              "仅输出完整画面，不要文字、二维码、边框、拼贴或界面。")
    return {"model": model, "input": {"messages": [{
        "role": "user", "content": [{"image": image}, {"text": prompt}]
    }]}, "parameters": {"n": 1, "prompt_extend": False}}


def download_image(url):
    if url.startswith("data:image/"):
        return base64.b64decode(url.split(",", 1)[1], validate=True)
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not (parsed.hostname or "").endswith((".aliyuncs.com", ".aliyuncs.com.cn"))
            or parsed.username or parsed.password or parsed.port not in (None, 443)):
        raise PostcardError("模型返回了无法读取的图片地址", 502)
    # Retry only the already generated file. A second POST could incur a second charge.
    for attempt in range(3):
        try:
            return read_result(url)
        except requests.RequestException:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def read_result(url):
    # This is a signed OSS URL. Do not forward the model API key.
    with aliyun_request("get", url, stream=True, timeout=(5, 25), allow_redirects=False) as response:
        if response.status_code != 200:
            raise PostcardError("未能下载生成图，请稍后重试", 502)
        out = bytearray()
        for chunk in response.iter_content(65536):
            out.extend(chunk)
            if len(out) > MAX_RESULT:
                raise PostcardError("生成的图片过大", 502)
        return bytes(out)


class PostcardService:
    def __init__(self, config):
        self.key = config.get("DASHSCOPE_API_KEY", "").strip()
        self.model = config.get("POSTCARD_MODEL") or "qwen-image-2.0"
        workspace = config.get("DASHSCOPE_WORKSPACE_ID", "").strip()
        region = config.get("DASHSCOPE_REGION") or "cn-beijing"
        # The console also shows the workspace's full API base URL. Extract
        # only the ID and rebuild the image endpoint on our trusted domain.
        if workspace.startswith("https://"):
            parsed = urlsplit(workspace)
            match = re.fullmatch(r"([a-z0-9-]+)\.(cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com",
                                 parsed.netloc.lower())
            if not match or match[2] != region:
                raise ValueError("业务空间网址与百炼地域不匹配，请检查配置")
            workspace = match[1]
        self.lock = threading.Lock()
        self.remaining = int(config.get("POSTCARD_MAX_REQUESTS") or 10)
        hosts = {"cn-beijing": "dashscope.aliyuncs.com", "ap-southeast-1": "dashscope-intl.aliyuncs.com"}
        if region not in hosts or (workspace and not re.fullmatch(r"[a-zA-Z0-9-]+", workspace)):
            raise ValueError("请检查百炼地域和业务空间 ID")
        host = f"{workspace}.{region}.maas.aliyuncs.com" if workspace else hosts[region]
        self.url = f"https://{host}/api/v1/services/aigc/multimodal-generation/generation"

    def generate(self, body):
        if not self.key:
            raise PostcardError("尚未配置阿里云图像编辑服务", 503)
        payload = build_request(body, self.model)
        if not self.lock.acquire(blocking=False):
            raise PostcardError("正在绘制其他明信片，请稍后重试", 429)
        try:
            if self.remaining <= 0:
                raise PostcardError("本轮测试的 AI 调用次数已用完", 429)
            self.remaining -= 1
            stage = "连接百炼"
            response = aliyun_request("post", self.url, json=payload, timeout=(6, 110), allow_redirects=False,
                                      headers={"Authorization": "Bearer " + self.key})
            if response.status_code in (401, 403):
                raise PostcardError("请检查百炼密钥、地域和模型权限", 502)
            if response.status_code == 429:
                raise PostcardError("图像服务繁忙，请稍后再试", 429)
            stage = "读取百炼响应"
            result = response.json()
            if response.status_code != 200 or result.get("code"):
                code = str(result.get("code", ""))
                label = code if re.fullmatch(r"[a-zA-Z.0-9_-]{1,60}", code) else str(response.status_code)
                raise PostcardError("百炼未能处理照片，错误代码 " + label, 502)
            content = result["output"]["choices"][0]["message"]["content"]
            url = next(item["image"] for item in content if isinstance(item.get("image"), str))
            stage = "下载已生成的图片"
            data = download_image(url)
            validate_image(data)
            return data
        except requests.Timeout as exc:
            raise PostcardError(stage + "超时", 504) from exc
        except requests.exceptions.SSLError as exc:
            raise PostcardError(stage + "时安全连接失败", 502) from exc
        except requests.ConnectionError as exc:
            raise PostcardError(stage + "时网络连接中断", 502) from exc
        except (requests.RequestException, KeyError, ValueError, TypeError, StopIteration, IndexError, AttributeError) as exc:
            raise PostcardError(stage + "失败，未收到有效图片", 502) from exc
        finally:
            self.lock.release()
