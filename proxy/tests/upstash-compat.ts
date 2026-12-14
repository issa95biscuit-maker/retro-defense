import { Redis } from '@upstash/redis';
import { UpstashLike } from '../lib/score';
declare const real: Redis;
export const assignable: UpstashLike = real;
