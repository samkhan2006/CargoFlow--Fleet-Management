import re
import logging
from typing import Any

SENSITIVE_KEYS_REGEX = re.compile(
    r'(password|token|secret|access_token|refresh_token|otp|otp_code|api_key|authorization|cvv|card_number)',
    re.IGNORECASE
)

JWT_REGEX = re.compile(r'eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}')
AUTH_HEADER_REGEX = re.compile(r'(Bearer\s+)[a-zA-Z0-9_\-\.]+', re.IGNORECASE)


def redact_sensitive_data(data: Any) -> Any:
    """Recursively redacts sensitive dictionary keys, JWT tokens, and credentials."""
    if isinstance(data, dict):
        redacted = {}
        for k, v in data.items():
            if SENSITIVE_KEYS_REGEX.search(str(k)):
                redacted[k] = '********'
            else:
                redacted[k] = redact_sensitive_data(v)
        return redacted
    elif isinstance(data, list):
        return [redact_sensitive_data(item) for item in data]
    elif isinstance(data, str):
        # Mask inline JWT tokens and Bearer headers
        masked = JWT_REGEX.sub('[REDACTED_JWT]', data)
        masked = AUTH_HEADER_REGEX.sub(r'\1[REDACTED_TOKEN]', masked)
        return masked
    return data


class SensitiveDataFilter(logging.Filter):
    """
    Log filter that intercepts logging records and masks sensitive keywords,
    API keys, passwords, OTPs, and authorization tokens before writing to log streams.
    """
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_sensitive_data(record.msg)
        elif isinstance(record.msg, (dict, list)):
            record.msg = redact_sensitive_data(record.msg)

        if record.args:
            if isinstance(record.args, dict):
                record.args = redact_sensitive_data(record.args)
            elif isinstance(record.args, tuple):
                record.args = tuple(redact_sensitive_data(arg) for arg in record.args)

        return True
