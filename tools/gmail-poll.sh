#!/bin/bash
# gmail-poll.sh - hands-friendly first Gmail poll (Diamond Karen 2026-12-25)
# Asks for creds at short prompts (password silent, never echoed, never in history).
cd "$(dirname "$0")/.." || exit 1
read -r -p "Gmail address: " GMAIL_USER
read -r -s -p "App Password: " GMAIL_APP_PASSWORD; echo
export GMAIL_USER GMAIL_APP_PASSWORD
node src/poller.js --gmail && node src/report.js
