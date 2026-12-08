# Static server for the e2e suite. http.server's default listen backlog of 5 overflows when
# several Playwright workers load pages at once, and dropped connections then stall for seconds.
import functools, http.server, os

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


http.server.ThreadingHTTPServer.request_queue_size = 256
http.server.ThreadingHTTPServer(('127.0.0.1', 4377), functools.partial(Quiet, directory=root)).serve_forever()
