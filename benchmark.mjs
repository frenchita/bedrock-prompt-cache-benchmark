import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing configuration: ${name}`);
  return value;
}

function price(name) {
  const raw = process.env[name]?.trim();
  const value = Number(raw);
  if (!raw || !Number.isFinite(value) || value < 0) {
    throw new Error(`Missing or invalid price: ${name}`);
  }
  return value;
}

function makePrefix() {
  const rules = Array.from({ length: 140 }, (_, index) => {
    const id = String(index + 1).padStart(3, '0');
    return `Procedure OPS-${id}: During a queue backlog, record queue depth and age of the oldest item. Compare the current arrival rate with the processing rate. Notify the on-call owner before changing worker capacity. After recovery, check that the queue drains without increasing downstream errors. Document the timeline in the incident record.`;
  });
  return [
    `Handbook edition ${randomUUID()}.`,
    'Use this synthetic operations handbook to answer in one short sentence.',
    ...rules
  ].join('\n');
}

async function measure({ client, modelId, prefix, label, question, cached, prices }) {
  const system = [{ text: prefix }];
  if (cached) {
    system.push({ cachePoint: { type: 'default' } });
  }

  const command = new ConverseCommand({
    modelId,
    system,
    messages: [{ role: 'user', content: [{ text: question }] }],
    inferenceConfig: { maxTokens: 64, temperature: 0 }
  });

  const start = performance.now();
  const response = await client.send(command);
  const clientMs = Math.round(performance.now() - start);
  const usage = response.usage;
  if (!Number.isInteger(usage?.inputTokens) || !Number.isInteger(usage?.outputTokens)) {
    throw new Error(`Missing token usage for ${label}`);
  }

  const input = usage.inputTokens;
  const output = usage.outputTokens;
  const write = usage.cacheWriteInputTokens ?? 0;
  const read = usage.cacheReadInputTokens ?? 0;
  const usd = (input * prices.input + output * prices.output
    + write * prices.write + read * prices.read) / 1_000_000;

  return { call: label, input, output, write, read, clientMs,
    bedrockMs: response.metrics?.latencyMs ?? null, usd };
}

async function main() {
  const region = required('AWS_REGION');
  const modelId = required('BEDROCK_MODEL_ID');
  const prices = {
    input: price('PRICE_INPUT'),
    output: price('PRICE_OUTPUT'),
    write: price('PRICE_CACHE_WRITE'),
    read: price('PRICE_CACHE_READ')
  };
  const prefix = makePrefix();
  const client = new BedrockRuntimeClient({ region, maxAttempts: 1 });
  const first = 'According to OPS-001, which two queue metrics should I record?';
  const second = 'According to OPS-002, whom should I notify before changing worker capacity?';
  const plan = [
    { label: 'baseline-1', question: first, cached: false },
    { label: 'baseline-2', question: second, cached: false },
    { label: 'cache-write', question: first, cached: true },
    { label: 'cache-read', question: second, cached: true }
  ];
  const rows = [];
  try {
    for (const request of plan) {
      try {
        rows.push(await measure({ client, modelId, prefix, prices, ...request }));
      } catch (error) {
        console.error(`Call failed: ${request.label}`, error);
        process.exitCode = 1;
        return;
      }
    }

    console.table(rows.map(row => ({ ...row, usd: row.usd.toFixed(8) })));
    const [base1, base2, cacheWrite, cacheRead] = rows;
    if (base1.write || base1.read || base2.write || base2.read
      || cacheWrite.write <= 0 || cacheWrite.read !== 0 || cacheRead.read <= 0) {
      throw new Error('Cache test failed: expected no baseline cache usage, then a write and a read.');
    }

    console.log(`Baseline pair (estimated USD): ${(base1.usd + base2.usd).toFixed(8)}`);
    console.log(`Cache pair (estimated USD): ${(cacheWrite.usd + cacheRead.usd).toFixed(8)}`);
    console.log(`Same question (client ms): baseline=${base2.clientMs}, cache read=${cacheRead.clientMs}`);
    console.log('OK: cache write and read confirmed');
  } finally {
    client.destroy();
  }
}

main().catch(error => {
  console.error(`${error.name}: ${error.message}`);
  process.exitCode = 1;
});
