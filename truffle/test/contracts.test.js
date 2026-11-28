const DocumentVerification = artifacts.require("DocumentVerification");
const PasswordMatcher = artifacts.require("PasswordMatcher");

contract("DocumentVerification", () => {
    it("records document hashes and rejects duplicate submissions", async () => {
        const contractInstance = await DocumentVerification.new();
        const documentHash = web3.utils.keccak256("sample-document");
        const receipt = await contractInstance.submitDocument(documentHash);

        assert.equal(receipt.logs[0].event, "DocumentSubmitted");
        assert.equal(receipt.logs[0].args.documentHash, documentHash);
        await expectRevert(
            contractInstance.submitDocument(documentHash),
            "Document already exists"
        );
    });
});

contract("PasswordMatcher", () => {
    it("matches equal strings and records every comparison", async () => {
        const contractInstance = await PasswordMatcher.new();

        const matchReceipt = await contractInstance.matchPasswords("same", "same");
        assert.equal(matchReceipt.logs[0].args.isMatch, true);

        const mismatchReceipt = await contractInstance.matchPasswords("first", "second");
        assert.equal(mismatchReceipt.logs[0].args.isMatch, false);
        assert.equal((await contractInstance.count()).toString(), "2");
    });
});

async function expectRevert(promise, message) {
    try {
        await promise;
        assert.fail("Expected transaction to revert");
    } catch (error) {
        assert.match(error.message, new RegExp(message));
    }
}
