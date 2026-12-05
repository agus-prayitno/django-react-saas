#! /bin/sh

set -e

pip install --upgrade pip
pip install -r server/requirements.txt

cd server/app
DB_HOST=postgres python manage.py test --settings=api.tests.settings
# TODO pylint
cd -
