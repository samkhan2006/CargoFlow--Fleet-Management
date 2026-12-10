import os
from pathlib import Path
import environ

# Resolve BASE_DIR
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Read .env.local (e.g. Neon CLI) and .env before evaluating DJANGO_ENV.
# Load .env.local first (overwrite=False) so local overrides take precedence
# over .env defaults while real process environment variables always win.
for env_file in (
    BASE_DIR / '.env.local',
    BASE_DIR.parent / '.env.local',
    BASE_DIR / '.env',
    BASE_DIR.parent / '.env',
):
    if env_file.exists():
        environ.Env.read_env(str(env_file))

django_env = os.environ.get('DJANGO_ENV', '').lower()

if django_env in ['production', 'prod']:
    from .production import *
else:
    from .development import *
