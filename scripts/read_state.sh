#!/usr/bin/env bash
# Read-only check of the deployed OrbitSplit contract on Stellar Testnet.
# Needs only the Stellar CLI (https://developers.stellar.org/docs/tools/cli). No keys required.
set -euo pipefail
CONTRACT_ID="${CONTRACT_ID:-CCXTMWOYZQBCJ4INJSKDXS3COM6HDFSPIEAXLG2BFCPD44KQ5DJGWG7P}"
SOURCE="${SOURCE:-GC66G32BMVI5ZSNDPQ6HLVA5RQS7YBFZO6TNUDUD7D7TW4LLNAMPLSAL}" # public key, simulation only

COUNT=$(stellar contract invoke --id "$CONTRACT_ID" --source-account "$SOURCE" --network testnet --send=no -- project_count)
echo "project_count = $COUNT"
for ((i = 0; i < COUNT; i++)); do
  echo "--- project $i"
  stellar contract invoke --id "$CONTRACT_ID" --source-account "$SOURCE" --network testnet --send=no -- get_project --project_id "$i"
done
