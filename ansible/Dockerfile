# Ansible control node for computers without Ansible, such as Windows.
FROM python:3.13-slim
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
RUN pip install --no-cache-dir ansible-core==2.21.*
COPY requirements.yml /tmp/
RUN ansible-galaxy collection install -r /tmp/requirements.yml
WORKDIR /ansible
ENV ANSIBLE_CONFIG=/ansible/ansible.cfg
