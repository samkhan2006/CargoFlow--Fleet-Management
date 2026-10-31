import os
from pathlib import Path
import environ

# Resolve BASE_DIR
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Read .env from project root or backend directory before evaluating DJANGO_ENV
root_env = BASE_DIR.parent / '.env'
backend_env = BASE_DIR / '.env'
if root_env.exists():
    environ.Env.read_env(str(root_env))
if backend_env.exists():
    environ.Env.read_env(str(backend_env))

django_env = os.environ.get('DJANGO_ENV', '').lower()

if django_env in ['production', 'prod']:
    from .production import *
else:
    from .development import *
