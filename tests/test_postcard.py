"""Local integration tests. Never send real photos or credentials to a provider."""
import base64
import io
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
                                                "POSTCARD_MAX_REQUESTS": "1"})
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
        upstream.return_value = Mock(status_code=200)
        upstream.return_value.json.return_value = {"output": {"choices": [{"message": {
            "content": [{"image": "https://result.oss-cn-beijing.aliyuncs.com/out.png"}]}}]}}
        download.return_value.__enter__.return_value.status_code = 200
        download.return_value.__enter__.return_value.iter_content.return_value = [image]
        response = self.submit()
        self.assertEqual(response.content, image)
        self.assertEqual(response.headers["Content-Type"], "image/png")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertNotIn("headers", download.call_args.kwargs)
        payload = upstream.call_args.kwargs["json"]
        content = payload["input"]["messages"][0]["content"]
        self.assertEqual(content[0]["image"], self.body["image"])
        self.assertIn("象鼻山", content[1]["text"])
        self.assertIn("自拍", content[1]["text"])
        self.assertEqual(self.submit().status_code, 429)
        upstream.assert_called_once()

    @patch("postcard_ai.requests.post")
    def test_no_provider_secrets_on_error(self, upstream):
        self.body.update(spot="jiumahuashan", style="clay")
        upstream.side_effect = requests.Timeout("mock-test-key")
        response = self.submit()
        self.assertEqual(response.status_code, 504)
        self.assertNotIn("mock-test-key", response.text)
        self.assertIn("九马画山", str(upstream.call_args.kwargs["json"]))
        self.assertIn("软陶", str(upstream.call_args.kwargs["json"]))


if __name__ == "__main__":
    unittest.main()
