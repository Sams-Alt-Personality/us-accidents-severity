#!/usr/bin/env bash
# Prepares a new Ubuntu EC2 server and starts the application. Run it once:
#   bash ec2-setup.sh
set -euo pipefail

REPO=https://github.com/Sams-Alt-Personality/us-accidents-severity.git

# Docker Engine and the Compose plugin from Docker's own package repository
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"

# Building the images needs more memory than a small instance has
if [ ! -f /swapfile ]; then
  sudo fallocate -l 3G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

cd "$HOME"
[ -d us-accidents-severity ] || git clone "$REPO"
cd us-accidents-severity
# sg applies the new docker group without logging out
sg docker -c 'bash deploy/start.sh'
