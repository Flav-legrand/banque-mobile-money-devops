#!/bin/bash
# À coller dans "User data" lors de la création de l'instance EC2 (Ubuntu).
# Installe Docker automatiquement au premier démarrage du serveur.
apt-get update -y
curl -fsSL https://get.docker.com | sh
usermod -aG docker ubuntu
mkdir -p /home/ubuntu/banque && chown ubuntu:ubuntu /home/ubuntu/banque
