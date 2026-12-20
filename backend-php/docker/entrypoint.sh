#!/bin/sh
set -e
# The setup runs as the web server user, so Apache can write to the database.
su -m -s /bin/sh www-data -c 'php bin/setup.php'
exec "$@"
