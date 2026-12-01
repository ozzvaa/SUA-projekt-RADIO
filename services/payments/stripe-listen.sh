#!/bin/sh
# Keep the active CLI signing secret in a shared volume for payments-api.
umask 022
rm -f /run/stripe-webhook/secret
/bin/stripe listen --color off --all-snapshot --forward-to http://payments-api:8000/payments/webhook 2>&1 | while IFS= read -r line; do
  case "$line" in
    *'Your webhook signing secret is whsec_'*)
      secret=${line#*Your webhook signing secret is }
      secret=${secret%% *}
      printf '%s' "$secret" > /run/stripe-webhook/secret.tmp
      mv /run/stripe-webhook/secret.tmp /run/stripe-webhook/secret
      printf '%s\n' 'Stripe webhook listener ready'
      ;;
    *) printf '%s\n' "$line" ;;
  esac
done
# Restart the sidecar if the listener exits, so webhook forwarding resumes.
exit 1
