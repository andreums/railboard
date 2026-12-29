import uvicorn

from .main import create_app

uvicorn.run(create_app(), host="0.0.0.0", port=5050, log_level="warning")
