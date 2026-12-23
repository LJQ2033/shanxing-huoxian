"""Local integration tests. Never send real photos or credentials to a provider."""
import base64
import io
import json
import os
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch, Mock

import requests
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "demo"))
from postcard_ai import PostcardService, aliyun_request
from serve import Handler, ThreadingHTTPServer


def fixture(fmt):
    target = io.BytesIO()
    Image.new("RGB", (640, 384), "#79a68b").save(target, fmt)
    return target.getvalue()


def vision(count, unrelated=None, **extra):
    fields = {"count": count, **extra}
    if unrelated is not None:
        fields["unrelated"] = unrelated
        fields.setdefault("hill_behind", False)
    response = Mock(status_code=200)
    response.json.return_value = {"choices": [{"message": {"content": json.dumps(fields)}}]}
    return response


def drawing(url=None):
    response = Mock(status_code=200)
    url = url or "data:image/png;base64," + base64.b64encode(fixture("PNG")).decode()
    response.json.return_value = {"output": {"choices": [{"message": {"content": [{"image": url}]}}]}}
    return response


class PostcardTest(unittest.TestCase):
    @patch.dict(os.environ, {"POSTCARD_ALIDNS": "1"})
    @patch("postcard_ai.requests.Session")
    @patch("postcard_ai.requests.get")
    def test_dns_only_receives_host(self, resolve, client):
        resolve.return_value.json.return_value = {"Answer": [{"type": 1, "data": "1.2.3.4"}]}
        host = "example.cn-beijing.maas.aliyuncs.com"
        aliyun_request("post", "https://" + host + "/api?test=value",
                       headers={"Authorization": "mock"}, allow_redirects=False)
        self.assertEqual(resolve.call_args.kwargs["params"], {"name": host, "type": "A"})
        self.assertNotIn("mock", str(resolve.call_args))
        self.assertNotIn("test=value", str(resolve.call_args))
        session = client.return_value.__enter__.return_value
        self.assertEqual(session.request.call_args.kwargs["headers"]["Host"], host)
        tls = session.mount.call_args.args[1].poolmanager.connection_pool_kw
        self.assertEqual((tls["assert_hostname"], tls["server_hostname"]), (host, host))

    def test_workspace_base_url(self):
        cfg = {"DASHSCOPE_WORKSPACE_ID": "https://example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"}
        self.assertEqual(PostcardService(cfg).url, PostcardService({"DASHSCOPE_WORKSPACE_ID": "example"}).url)
        with self.assertRaises(ValueError):
            PostcardService({**cfg, "DASHSCOPE_REGION": "ap-southeast-1"})
        with self.assertRaises(ValueError):
            PostcardService({"DASHSCOPE_WORKSPACE_ID": "https://other.invalid/api/v1"})

    def setUp(self):
        env = patch.dict(os.environ, {"POSTCARD_ALIDNS": "0"})
        env.start()
        self.addCleanup(env.stop)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.origin = f"http://127.0.0.1:{self.server.server_port}"
        self.server.certificate_only = False
        self.server.origins = {self.origin}
        self.server.postcards = PostcardService({"DASHSCOPE_API_KEY": "mock-test-key",
                                                "POSTCARD_MAX_REQUESTS": "3"})
        self.api = self.origin + "/api/postcard"
        self.client = requests.Session()
        self.client.trust_env = False
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.client.close)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.body = {"consent": True, "style": "ink", "spot": "xiangbishan",
                     "image": "data:image/jpeg;base64," + base64.b64encode(fixture("JPEG")).decode()}

    def submit(self, origin=None):
        return self.client.post(self.api, headers={"Origin": origin or self.origin}, json=self.body, timeout=4)

    @patch("postcard_ai.requests.post")
    def test_no_upload_without_consent_or_key(self, upstream):
        self.assertEqual(self.submit("https://other.invalid").status_code, 403)
        self.body["consent"] = False
        self.assertEqual(self.submit().status_code, 400)
        self.body.update(consent=True, image="https://other.invalid/photo.jpg")
        self.assertEqual(self.submit().status_code, 400)
        self.body.update(image="data:image/jpeg;base64," + base64.b64encode(fixture("JPEG")).decode(),
                         subject="invalid")
        self.assertEqual(self.submit().status_code, 400)
        self.server.certificate_only = True
        self.assertEqual(self.submit().status_code, 404)
        self.server.certificate_only = False
        self.server.postcards.key = ""
        self.assertEqual(self.client.get(self.api + "/status").json(), {"enabled": False})
        self.assertEqual(self.submit().status_code, 503)
        upstream.assert_not_called()

    @patch("postcard_ai.requests.get")
    @patch("postcard_ai.requests.post")
    def test_edit_and_budget(self, upstream, download):
        image = fixture("PNG")
        self.body.update(trunkSide="left")
        upstream.side_effect = [vision(0), drawing("https://result.oss-cn-beijing.aliyuncs.com/out.png"),
                                vision(0, False, facing="left", arch_side="left")]
        download.return_value.__enter__.return_value.status_code = 200
        download.return_value.__enter__.return_value.iter_content.return_value = [image]
        response = self.submit()
        self.assertEqual(response.content, image)
        self.assertEqual(response.headers["Content-Type"], "image/png")
        self.assertEqual(response.headers["X-Postcard-People"], "0")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertNotIn("headers", download.call_args.kwargs)
        check, edit, review = upstream.call_args_list
        self.assertTrue(check.args[0].endswith("/chat/completions"))
        self.assertEqual(review.args[0], check.args[0])
        self.assertEqual(len(review.kwargs["json"]["messages"][0]["content"]), 3)
        payload = edit.kwargs["json"]
        content = payload["input"]["messages"][0]["content"]
        self.assertEqual(content[0]["image"], self.body["image"])
        self.assertIn("象鼻山", content[1]["text"])
        self.assertIn("全画只有这一头象", content[1]["text"])
        self.assertIn("朝画面左侧", content[1]["text"])
        self.assertIn("固定原片机位", content[1]["text"])
        self.assertNotIn("重新安排构图", content[1]["text"])
        self.assertNotIn("头微侧向观众", content[1]["text"])
        self.assertIn("原创童话小象", str(review.kwargs["json"]))
        self.assertIn("无人山水", content[1]["text"])
        self.assertNotIn("自拍", content[1]["text"])
        self.assertNotIn("合影", content[1]["text"])
        self.assertFalse(payload["parameters"]["prompt_extend"])
        self.assertEqual(self.submit().status_code, 429)
        self.assertEqual(upstream.call_count, 3)

    @patch("postcard_ai.requests.post")
    def test_auto_group_keeps_count(self, upstream):
        self.body.update(subject="auto", spot="jiumahuashan", style="clay")
        upstream.side_effect = [vision(3), drawing(), vision(3, False)]
        response = self.submit()
        self.assertEqual(response.content, fixture("PNG"))
        self.assertEqual(response.headers["X-Postcard-People"], "3")
        edit = upstream.call_args_list[1].kwargs["json"]["input"]["messages"][0]["content"][1]["text"]
        for word in ("3位", "美化", "九马画山", "软陶"):
            self.assertIn(word, edit)
        self.assertNotIn("无人山水", edit)
        self.assertNotIn("幼象", edit)
        self.assertNotIn("原创童话小象", str(upstream.call_args_list[2].kwargs["json"]))

    @patch("postcard_ai.requests.post")
    def test_elephant_redraw_preserves_foreground_portrait(self, upstream):
        self.body.update(subject="portrait", spot="xiangbishan", style="ink")
        upstream.side_effect = [vision(1, arch_side="right"), drawing(), vision(1, False, facing="right")]
        response = self.submit()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["X-Postcard-People"], "1")
        prompt = upstream.call_args_list[1].kwargs["json"]["input"]["messages"][0]["content"][1]["text"]
        for word in ("青绿水彩", "幼象", "1位留影主角", "原始位置", "朝画面右侧"):
            self.assertIn(word, prompt)
        self.assertNotIn("无人山水", prompt)

    @patch("postcard_ai.requests.post")
    def test_opposite_bank_uses_registered_direction_without_extra_detection(self, upstream):
        self.body.update(subject="scenery", style="clay", trunkSide="right")
        upstream.side_effect = [drawing(), vision(0, False, facing="right", arch_side="right")]
        self.assertEqual(self.submit().status_code, 200)
        prompt = upstream.call_args_list[0].kwargs["json"]["input"]["messages"][0]["content"][1]["text"]
        self.assertIn("朝画面右侧", prompt)
        self.assertIn("软陶", prompt)
        self.assertNotIn("朝画面左侧", prompt)
        self.assertEqual(upstream.call_count, 2)

    @patch("postcard_ai.requests.post")
    def test_blocks_elephant_in_front_of_original_hill(self, upstream):
        self.body.update(subject="scenery", trunkSide="left")
        upstream.side_effect = [drawing(), vision(0, False, hill_behind=True, facing="left")]
        result = self.submit()
        self.assertEqual(result.status_code, 422)
        self.assertIn("主体和构图", result.json()["error"])
        self.assertEqual(upstream.call_count, 2)

    @patch("postcard_ai.requests.post")
    def test_mirrored_front_or_unverifiable_elephant_is_blocked(self, upstream):
        self.body.update(subject="scenery")
        for hint, source, direction in [("left", "left", "right"), ("right", "right", "left"),
                                        (None, "left", "right"), (None, "right", "front"),
                                        (None, "unknown", "unknown"), ("left", "left", None)]:
            with self.subTest(hint=hint, source=source, direction=direction):
                self.server.postcards.remaining = 2
                upstream.reset_mock()
                self.body.update(trunkSide=hint)
                upstream.side_effect = [drawing(), vision(0, False, facing=direction, arch_side=source)]
                result = self.submit()
                self.assertEqual(result.status_code, 422)
                self.assertIn("朝向", result.json()["error"])
                self.assertEqual(upstream.call_count, 2)

    @patch("postcard_ai.requests.post")
    def test_scenery_still_checks_result(self, upstream):
        self.body.update(subject="scenery")
        upstream.side_effect = [drawing(), vision(3, False)]
        result = self.submit()
        self.assertEqual(result.status_code, 422)
        self.assertIn("多余人物", result.json()["error"])
        self.assertEqual(upstream.call_count, 2)
        self.assertIn("无人山水", str(upstream.call_args_list[0].kwargs["json"]))

    @patch("postcard_ai.requests.post")
    def test_no_portrait_without_a_subject(self, upstream):
        self.body.update(subject="portrait")
        upstream.return_value = vision(0)
        self.assertEqual(self.submit().status_code, 422)
        self.assertIn("chat/completions", upstream.call_args.args[0])
        upstream.assert_called_once()

    @patch("postcard_ai.requests.post")
    def test_blocks_changes_and_unverified_drawings_without_retry(self, upstream):
        for before, after, extra, status in [(0, 1, False, 422), (2, 1, False, 422),
                                             (0, 0, True, 422), (0, 0, None, 502),
                                             (1, True, False, 502)]:
            with self.subTest(before=before, after=after, extra=extra):
                self.server.postcards.remaining = 3
                upstream.reset_mock()
                upstream.side_effect = [vision(before), drawing(), vision(after, extra)]
                self.assertEqual(self.submit().status_code, status)
                self.assertEqual(upstream.call_count, 3)

    @patch("postcard_ai.requests.post")
    def test_rejects_malformed_count_before_editing(self, upstream):
        for count in (None, -1, True, "2", 1.5):
            self.server.postcards.remaining = 3
            upstream.reset_mock()
            upstream.return_value = vision(count)
            self.assertEqual(self.submit().status_code, 502)
            upstream.assert_called_once()

    @patch("postcard_ai.requests.post")
    def test_reserve_budget_for_review(self, upstream):
        self.server.postcards.remaining = 2
        self.assertEqual(self.submit().status_code, 429)
        upstream.assert_not_called()

    @patch("postcard_ai.requests.post")
    def test_no_provider_secrets_on_error(self, upstream):
        self.body.update(spot="jiumahuashan", style="clay")
        upstream.side_effect = [vision(0), requests.Timeout("mock-test-key")]
        response = self.submit()
        self.assertEqual(response.status_code, 504)
        self.assertNotIn("mock-test-key", response.text)
        self.assertIn("九马画山", str(upstream.call_args.kwargs["json"]))
        self.assertIn("软陶", str(upstream.call_args.kwargs["json"]))


if __name__ == "__main__":
    unittest.main()
