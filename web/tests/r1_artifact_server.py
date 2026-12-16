"""Serve the built UI with a private local workspace until Playwright closes stdin."""

import hashlib
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from werkzeug.serving import make_server

WEB = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(WEB), str(WEB.parent / "src")]
from server import TARGET, create_app
from workspace import Workspace


class ArtifactWorkspace(Workspace):
    def compile(self, job, source):
        artifact = b"fixture wheel\x00\xff"
        filename = f"{job['module']}-{job['wheelVersion']}-cp310-abi3-win_amd64.whl"
        self.update(
            job,
            artifact,
            status="ready",
            filename=filename,
            sha256=hashlib.sha256(artifact).hexdigest(),
        )


def main():
    with TemporaryDirectory() as root, ThreadPoolExecutor(max_workers=1) as pool:
        store = ArtifactWorkspace(Path(root), pool, TARGET)

        # Bind first so Flask can validate the actual Host and scope its session cookie.
        def dispatch(environ, start_response):
            return app(environ, start_response)

        with make_server("127.0.0.1", 0, dispatch) as httpd:
            app = create_app(store, httpd.server_port)
            thread = Thread(target=httpd.serve_forever)
            thread.start()
            try:
                print(httpd.server_port, flush=True)
                for key in sys.stdin:
                    with store.db() as db:
                        expired = db.execute(
                            "UPDATE jobs SET expires=0 WHERE id=?", (key.strip(),)
                        )
                    print(expired.rowcount, flush=True)
            finally:
                httpd.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
