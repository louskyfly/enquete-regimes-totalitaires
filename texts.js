/* ================================================================== */
/* Textes partagés de l'enquête                                       */
/* Les modifications du professeur passent par un canal MQTT public,  */
/* en message retenu : tous les appareils reçoivent la même version.  */
/* Aucune donnée d'élève n'y transite.                                */
/* ================================================================== */
window.EnqueteTexts = (() => {
  const BROKERS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
    "wss://test.mosquitto.org:8081/mqtt"
  ];
  const TOPIC = "enquete-regimes/texts/v1";
  const TIMEOUT = 1500;

  let clients = [];
  let connected = false;
  let connectWaiters = [];
  let overrides = {};
  let loaded = false;
  let loadWaiters = [];
  let timer = null;
  let pending = null;
  let pendingAt = -1;
  let settleTimer = null;

  function finish(value) {
    if (loaded) return;
    loaded = true;
    if (value && typeof value === "object") delete value.__at;
    overrides = value && typeof value === "object" ? value : {};
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const waiters = loadWaiters;
    loadWaiters = [];
    waiters.forEach((cb) => {
      try {
        cb(overrides);
      } catch (_) {}
    });
  }

  function connect(cb) {
    if (typeof mqtt === "undefined") {
      cb?.(false);
      return;
    }
    if (clients.length) {
      if (connected) {
        cb?.(true);
        return;
      }
      const waiter = cb;
      connectWaiters.push(waiter);
      setTimeout(() => {
        const index = connectWaiters.indexOf(waiter);
        if (index >= 0) {
          connectWaiters.splice(index, 1);
          waiter?.(false);
        }
      }, 5000);
      return;
    }

    BROKERS.forEach((url) => {
      const c = mqtt.connect(url, {
        clientId: "enquete-" + Math.random().toString(16).slice(2),
        clean: true,
        connectTimeout: 5000,
        reconnectPeriod: 6000
      });
      c.on("message", (topic, payload) => {
        if (topic !== TOPIC) return;
        try {
          const data = JSON.parse(payload.toString());
          const at = Number(data && data.__at) || 0;
          if (!pending || at >= pendingAt) { pending = data; pendingAt = at; }
          if (timer) { clearTimeout(timer); timer = null; }
          clearTimeout(settleTimer);
          settleTimer = setTimeout(() => finish(pending), 600);
        } catch (_) {}
      });
      c.on("connect", () => {
        c.subscribe(TOPIC, { qos: 1 });
        if (connected) return;
        connected = true;
        connectWaiters.forEach((waiter) => waiter?.(true));
        connectWaiters = [];
        cb?.(true);
      });
      c.on("close", () => {
        if (clients.every((x) => !x.connected)) connected = false;
      });
      c.on("error", () => {});
      clients.push(c);
    });
  }

  function publishAll(payload) {
    clients.forEach((c) => {
      try {
        if (c.connected) c.publish(TOPIC, payload, { qos: 1, retain: true });
      } catch (_) {}
    });
  }

  function load(cb) {
    if (loaded) {
      cb?.(overrides);
      return;
    }
    loadWaiters.push(cb);
    if (!timer) timer = setTimeout(() => finish({}), TIMEOUT);
    connect((ok) => {
      if (!ok) finish({});
    });
  }

  function save(next) {
    overrides = next && typeof next === "object" ? next : {};
    connect((ok) => {
      if (!ok) return;
      publishAll(JSON.stringify({ ...overrides, __at: Date.now() }));
    });
  }

  return { load, save, get: () => overrides };
})();
