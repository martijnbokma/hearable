'use strict';

const { spawnSync } = require('node:child_process');

const port = Number(process.env.PORT || 8080);

/**
 * Return PIDs currently listening on the given TCP port.
 * @param {number} targetPort
 * @returns {number[]}
 */
function getListeningPids(targetPort) {
  const result = spawnSync('lsof', [`-tiTCP:${targetPort}`, '-sTCP:LISTEN'], {
    encoding: 'utf8',
  });
  if (result.error || !result.stdout) {
    return [];
  }
  return result.stdout
    .split(/\s+/)
    .map((line) => Number(line.trim()))
    .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
}

/**
 * Send a signal to each PID, ignoring processes that already exited.
 * @param {number[]} pids
 * @param {NodeJS.Signals} signal
 */
function signalAll(pids, signal) {
  for (const pid of pids) {
    try {
      process.kill(pid, signal);
    } catch (err) {
      if (err && /** @type {NodeJS.ErrnoException} */ (err).code !== 'ESRCH') {
        throw err;
      }
    }
  }
}

/**
 * Wait until no process is listening on targetPort or timeoutMs elapses.
 * @param {number} targetPort
 * @param {number} timeoutMs
 * @returns {Promise<boolean>}
 */
async function waitUntilPortFree(targetPort, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (getListeningPids(targetPort).length === 0) {
      return true;
    }
    await Bun.sleep(50);
  }
  return getListeningPids(targetPort).length === 0;
}

async function main() {
  if (!Number.isInteger(port) || port <= 0) {
    return;
  }

  const pids = getListeningPids(port);
  if (pids.length === 0) {
    return;
  }

  signalAll(pids, 'SIGTERM');
  let freed = await waitUntilPortFree(port, 1500);

  if (!freed) {
    const remaining = getListeningPids(port);
    if (remaining.length > 0) {
      signalAll(remaining, 'SIGKILL');
      freed = await waitUntilPortFree(port, 500);
    }
  }

  if (freed) {
    console.log(`Stopped existing process on port ${port} (PID ${pids.join(', ')})`);
  } else {
    console.error(`Port ${port} is still in use (PID ${getListeningPids(port).join(', ')})`);
    process.exit(1);
  }
}

main();
