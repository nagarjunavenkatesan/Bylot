/**
 * Lightweight 3-state Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN)
 * with per-call timeout and graceful fallback support.
 */
const STATES = {
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  HALF_OPEN: "HALF_OPEN"
};

class CircuitBreakerOpenError extends Error {
  constructor(name, nextAttemptAt) {
    super(`Circuit breaker '${name}' is OPEN until ${new Date(nextAttemptAt).toISOString()}`);
    this.name = "CircuitBreakerOpenError";
    this.code = "CIRCUIT_OPEN";
    this.nextAttemptAt = nextAttemptAt;
  }
}

class CircuitBreakerTimeoutError extends Error {
  constructor(name, timeoutMs) {
    super(`External call '${name}' timed out after ${timeoutMs}ms`);
    this.name = "CircuitBreakerTimeoutError";
    this.code = "ETIMEDOUT";
  }
}

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.timeoutMs = Number(options.timeoutMs || 5000);
    this.failureThreshold = Number(options.failureThreshold || 3);
    this.resetTimeoutMs = Number(options.resetTimeoutMs || 30000);
    this.halfOpenSuccessThreshold = Number(options.halfOpenSuccessThreshold || 1);
    this.isFailure = typeof options.isFailure === "function" ? options.isFailure : () => true;

    this.state = STATES.CLOSED;
    this.consecutiveFailures = 0;
    this.halfOpenSuccesses = 0;
    this.lastFailureAt = null;
    this.nextAttemptAt = 0;
    this.totalCalls = 0;
    this.totalFailures = 0;
    this.totalTimeouts = 0;
    this.totalShortCircuits = 0;
  }

  _canExecute() {
    if (this.state === STATES.CLOSED) return true;
    if (this.state === STATES.OPEN) {
      if (Date.now() >= this.nextAttemptAt) {
        this.state = STATES.HALF_OPEN;
        this.halfOpenSuccesses = 0;
        return true;
      }
      return false;
    }
    // HALF_OPEN allows probe calls
    return true;
  }

  _recordSuccess() {
    if (this.state === STATES.HALF_OPEN) {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenSuccessThreshold) {
        this.state = STATES.CLOSED;
        this.consecutiveFailures = 0;
        this.halfOpenSuccesses = 0;
        this.nextAttemptAt = 0;
      }
    } else {
      this.consecutiveFailures = 0;
    }
  }

  _recordFailure(err) {
    this.totalFailures += 1;
    this.lastFailureAt = Date.now();
    if (err instanceof CircuitBreakerTimeoutError || err?.code === "ETIMEDOUT") {
      this.totalTimeouts += 1;
    }

    if (this.state === STATES.HALF_OPEN) {
      this._trip();
      return;
    }

    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this._trip();
    }
  }

  _trip() {
    this.state = STATES.OPEN;
    this.nextAttemptAt = Date.now() + this.resetTimeoutMs;
    this.halfOpenSuccesses = 0;
  }

  reset() {
    this.state = STATES.CLOSED;
    this.consecutiveFailures = 0;
    this.halfOpenSuccesses = 0;
    this.lastFailureAt = null;
    this.nextAttemptAt = 0;
  }

  async execute(fn, fallback = null) {
    this.totalCalls += 1;

    if (!this._canExecute()) {
      this.totalShortCircuits += 1;
      const openErr = new CircuitBreakerOpenError(this.name, this.nextAttemptAt);
      if (typeof fallback === "function") {
        return fallback(openErr);
      }
      throw openErr;
    }

    let timer = null;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new CircuitBreakerTimeoutError(this.name, this.timeoutMs));
        }, this.timeoutMs);
        if (timer.unref) timer.unref();
      });

      const result = await Promise.race([Promise.resolve().then(fn), timeoutPromise]);
      this._recordSuccess();
      return result;
    } catch (err) {
      if (this.isFailure(err)) {
        this._recordFailure(err);
      }
      if (typeof fallback === "function") {
        return fallback(err);
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  getSnapshot() {
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      resetTimeoutMs: this.resetTimeoutMs,
      timeoutMs: this.timeoutMs,
      lastFailureAt: this.lastFailureAt ? new Date(this.lastFailureAt).toISOString() : null,
      nextAttemptAt: this.nextAttemptAt ? new Date(this.nextAttemptAt).toISOString() : null,
      stats: {
        totalCalls: this.totalCalls,
        totalFailures: this.totalFailures,
        totalTimeouts: this.totalTimeouts,
        totalShortCircuits: this.totalShortCircuits
      }
    };
  }
}

const registry = new Map();

function registerBreaker(breaker) {
  registry.set(breaker.name, breaker);
  return breaker;
}

function getAllBreakerSnapshots() {
  const snapshots = {};
  for (const [name, breaker] of registry.entries()) {
    snapshots[name] = breaker.getSnapshot();
  }
  return snapshots;
}

module.exports = {
  STATES,
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitBreakerTimeoutError,
  registerBreaker,
  getAllBreakerSnapshots
};
