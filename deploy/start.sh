#!/usr/bin/env bash
# Builds and starts the application on the EC2 server, then installs the monitoring tools.
set -euo pipefail
cd "$(dirname "$0")/.."

token=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')
ip=$(curl -fsS http://169.254.169.254/latest/meta-data/public-ipv4 -H "X-aws-ec2-metadata-token: $token")

[ -f .env ] || cp .env.example .env
# The public IP can change when the instance is stopped, so these are set on every run.
sed -i -e 's|^FRONTEND_PORT=.*|FRONTEND_PORT=80|' \
       -e "s|^CORS_ALLOWED_ORIGINS=.*|CORS_ALLOWED_ORIGINS=http://$ip|" .env

docker compose up -d --build --wait --wait-timeout 300
docker compose ps

docker build -q -t accidents-ansible ansible
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD/ansible:/ansible:ro" \
  accidents-ansible ansible-playbook install_monitoring.yml

echo "Application: http://$ip"
echo "PHP API:     http://$ip:8080/api/health"
