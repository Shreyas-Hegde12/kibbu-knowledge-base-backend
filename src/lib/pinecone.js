import {Pinecone} from '@pinecone-database/pinecone';

const pn = new Pinecone({
    apiKey: process.env.PINECONE_API_KEY
});
const indexName =  process.env.PINECONE_INDEXNAME;
const indexHost = process.env.PINECONE_INDEXHOST;

const namespace = pn.index(indexName,indexHost).namespace('__default__');

export default namespace;