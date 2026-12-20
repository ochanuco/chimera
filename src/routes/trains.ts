import { Hono } from 'hono';
import { createTrainSchema } from '../schemas/request-payloads';
import { createTrainFromTags, planTrain, loraTrainPlanView } from '../lib/train';
import { defaultRecipeRef } from '../lib/requests';
import { notifyHub, runInBackground } from '../lib/hub-notify';
import { serializeRequest } from '../lib/serialize';
import { parseOrThrow } from '../lib/validate';
import type { AppEnv } from '../types';

/** 画風 LoRA の学習 (kind train) を、今の `lora:train` から積む口 (docs/worker-protocol-payload-train.md)。GUI が選ぶのは mode と epochs だけ。 */
export const trains = new Hono<AppEnv>();

trains.get('/plan', async (c) => c.json(loraTrainPlanView(await planTrain(c.env.DB))));

trains.post('/', async (c) => {
  const body = parseOrThrow(createTrainSchema, await c.req.json());
  const { row, created } = await createTrainFromTags(c.env.DB, body, { createdBy: 'gui', defaultRecipeRef: defaultRecipeRef(c.env) });
  if (created) runInBackground(c, notifyHub(c.env, 'queued', row));
  return c.json(serializeRequest(row), created ? 201 : 200);
});
