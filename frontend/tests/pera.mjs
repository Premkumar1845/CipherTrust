// Exercise the installed Pera encoder offline. No network or funded account.
import assert from "node:assert/strict";
import sdk from "algosdk";
import { PeraWalletConnect } from "@perawallet/connect";

const {addr,sk} = sdk.generateAccount();
const transport = {
  platform: "offline",
  signTransactionWithMobile([request]) {
    assert.notDeepEqual(request.signers, [], "Pera would skip signing");
    const decoded = sdk.decodeUnsignedTransaction(Buffer.from(request.txn, "base64"));
    return [decoded.signTxn(sk)];
  }
};
for (const kind of ["identity","consent","proof","certificate"]) {
  const txn = sdk.makePaymentTxnWithSuggestedParamsFromObject({
    from: addr, to: addr, amount: 0,
    note: new TextEncoder().encode("CipherTrust/TestNet/v1/"+kind+"/1/1/"+"a".repeat(64)),
    suggestedParams: {
      flatFee: true, fee: 1000, genesisID: "testnet-v1.0",
      genesisHash: Buffer.alloc(32,1).toString("base64"), firstRound: 1, lastRound: 1001
    }
  });
  const [signed] = await PeraWalletConnect.prototype.signTransaction.call(
    transport, [[{txn,signers:[addr]}]], addr
  );
  assert.equal(sdk.decodeSignedTransaction(signed).txn.txID(), txn.txID());
  console.log(kind, "passed");
}
