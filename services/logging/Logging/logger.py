from datetime import datetime
from enum import Enum


class LogType(Enum):
    INFO = "Info"
    ERROR = "Error"
    WARN = "Warn"


class Logger:
    def __init__(self, app_name: str):
        self.app_name = app_name

    def log(self, log_type: LogType, url: str, correlation_id: str, message: str):
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        log_message = (
            f"{timestamp:<20} "
            f"{log_type.value:<6} "
            f"{url} "
            f"{correlation_id} "
            f"{self.app_name} - "
            f"{message}"
        )

        print(log_message)
        return log_message

    def info(self, url: str, correlation_id: str, message: str):
        return self.log(LogType.INFO, url, correlation_id, message)

    def error(self, url: str, correlation_id: str, message: str):
        return self.log(LogType.ERROR, url, correlation_id, message)

    def warn(self, url: str, correlation_id: str, message: str):
        return self.log(LogType.WARN, url, correlation_id, message)

if __name__ == "__main__":
    logger = Logger("LogService")

    logger.info("/users", "abc-123", "User successfully created")
    logger.error("/users", "abc-123", "Failed to create user")
    logger.warn("/users", "abc-123", "Deprecated endpoint used")