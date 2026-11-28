// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract DocumentVerification {
    bytes32[] private documentHashes;
    mapping(bytes32 => bool) private documentExists;

    event DocumentSubmitted(bytes32 documentHash);

    function submitDocument(bytes32 documentHash) public returns (bool) {
        require(!documentExists[documentHash], "Document already exists");

        documentHashes.push(documentHash);
        documentExists[documentHash] = true;
        emit DocumentSubmitted(documentHash);
        return true;
    }

    function getDocumentCount() public view returns (uint256) {
        return documentHashes.length;
    }

    function isDocumentExists(bytes32 documentHash) public view returns (bool) {
        return documentExists[documentHash];
    }
}
