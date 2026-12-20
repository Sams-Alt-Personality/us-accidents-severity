# Deploy on AWS EC2

AWS may charge for the instance, storage and public IPv4 address. Check the price for your region first, and terminate the instance when you no longer need it.

## 1. Launch the instance

In the AWS console, open **EC2 > Launch instance** and choose:

| Setting | Value |
|---|---|
| Image | Ubuntu Server 24.04 LTS, 64-bit (x86) |
| Instance type | `t3.small` (2 GB memory) or larger |
| Key pair | Create one and keep the `.pem` file private |
| Storage | 20 GB gp3 |
| Auto-assign public IP | Enable |

Security group, inbound rules:

| Type | Port | Source | Purpose |
|---|---|---|---|
| SSH | 22 | My IP | Administration |
| HTTP | 80 | 0.0.0.0/0 | Web page |
| Custom TCP | 8080 | 0.0.0.0/0 | PHP API |

Do not open port 5000. The model service is only used inside the Docker network.

## 2. Install and start

On your computer, from the project root (replace the key path and address):

```
scp -i path\to\key.pem deploy/ec2-setup.sh ubuntu@PUBLIC_IP:
ssh -i path\to\key.pem ubuntu@PUBLIC_IP
```

On the server:

```
bash ec2-setup.sh
```

The script installs Docker and Compose, adds 3 GB of swap for the build, downloads the `main` branch, starts the containers and runs the Ansible playbook. The new code must therefore be on `main` first.

## 3. Check it

Open `http://PUBLIC_IP` in a browser, and `http://PUBLIC_IP:8080/api/health` for the API. Use `http`, not `https`.

There is no HTTPS, so passwords are not encrypted on the way to the server. Use a made-up email address and password for the demo.

If the instance is stopped and started, its public IP changes. Run `bash deploy/start.sh` again in `~/us-accidents-severity` to update the settings.

## Optional: deploy from GitHub Actions

`integration-e2e.yml` can update the server after all tests pass on `main`. The job is skipped until you add these under **Settings > Secrets and variables > Actions**:

- Variable `EC2_HOST`: the public IP
- Secret `EC2_SSH_KEY`: the private key
- Secret `EC2_KNOWN_HOSTS`: the output of `ssh-keyscan PUBLIC_IP`

GitHub's servers must also be able to reach port 22, which the "My IP" rule blocks. Opening SSH to everyone makes the security group weaker, so updating the server by hand is the safer choice for this project.
