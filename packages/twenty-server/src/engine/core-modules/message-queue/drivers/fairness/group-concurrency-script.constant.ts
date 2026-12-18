export const GROUP_CONCURRENCY_ACQUIRE_SCRIPT = `
local runningKey = KEYS[1]
local jobId = ARGV[1]
local maxRunning = tonumber(ARGV[2])
local leaseMs = tonumber(ARGV[3])
local time = redis.call('TIME')
-- 1000.0 forces float math; epoch-ms overflows 32-bit integer Lua runtimes such as ioredis-mock's fengari
local nowMs = tonumber(time[1]) * 1000.0 + math.floor(tonumber(time[2]) / 1000)

redis.call('ZREMRANGEBYSCORE', runningKey, '-inf', nowMs)

if redis.call('ZSCORE', runningKey, jobId) == false and redis.call('ZCARD', runningKey) >= maxRunning then
  return 0
end

redis.call('ZADD', runningKey, nowMs + leaseMs, jobId)
redis.call('PEXPIRE', runningKey, leaseMs)

return 1
`;
