"""
Bridge module for backward compatibility.
Loads environment-specific settings (development or production) from config.settings package.
"""
from config.settings import *  # noqa: F401, F403
