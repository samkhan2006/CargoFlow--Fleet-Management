import os

django_env = os.environ.get('DJANGO_ENV', '').lower()

if django_env in ['production', 'prod']:
    from .production import *
else:
    from .development import *
