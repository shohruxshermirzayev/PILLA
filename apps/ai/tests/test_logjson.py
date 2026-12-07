import json
import logging
import logging.config
import sys

from pilla_ai.logjson import JsonFormatter, uvicorn_log_config


def test_json_line_has_fields_and_no_traceback_text():
    try:
        raise ValueError("maxfiy savol matni")
    except ValueError:
        info = sys.exc_info()
    record = logging.LogRecord(
        "pilla_ai.mentor", logging.ERROR, __file__, 1, "mentor.failed kind=%s", ("x",), info
    )
    line = JsonFormatter().format(record)
    data = json.loads(line)
    assert data["level"] == "error"
    assert data["service"] == "ai"
    assert data["logger"] == "pilla_ai.mentor"
    assert data["msg"] == "mentor.failed kind=x"
    assert data["exc_type"] == "ValueError"
    assert "maxfiy savol matni" not in line
    assert "\n" not in line


def test_uvicorn_config_disables_access_log():
    config = uvicorn_log_config()
    assert config["loggers"]["uvicorn.access"]["handlers"] == []
    logging.config.dictConfig(config)  # sozlama yaroqli
    logging.config.dictConfig({"version": 1, "disable_existing_loggers": False})
