import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
const require = createRequire(import.meta.url),
  ts = require("typescript"),
  vue = require("vue"),
  { parse, compileScript } = require("@vue/compiler-sfc");
const tick = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function deferred() {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}
function harness() {
  const calls = [],
    initial = deferred(),
    sending = deferred();
  let first = true;
  let nextPage = [];
  let receipts = [];
  let receiptHook = () => {};
  const item = {
    conversation: {
      id: 1,
      studentUserId: 1,
      hrUserId: 2,
      studentReadId: 0,
      hrReadId: 0,
    },
    job: { jobTitle: "Java" },
    unread: 0,
  };
  const api = {
    getMessageReceipts: async () => {
      receiptHook();
      return receipts;
    },
    listMessages: async (id, params) => {
      calls.push(params);
      if (first) {
        first = false;
        return initial.promise;
      }
      const page = nextPage;
      nextPage = [];
      return page;
    },
    sendMessage: () => sending.promise,
    markRead: async () => {},
    listApplications: async () => [],
  };
  const source = compileScript(
    parse(
      readFileSync(
        new URL("../src/views/chat/index.vue", import.meta.url),
        "utf8",
      ),
    ).descriptor,
    { id: "chat-test" },
  ).content;
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const mod = { exports: {} },
    events = new EventTarget(),
    doc = new EventTarget();
  doc.visibilityState = "visible";
  const context = vm.createContext({
    console,
    window: events,
    document: doc,
    crypto: webcrypto,
    Event,
    Map,
    Set,
  });
  vm.compileFunction(js, ["require", "module", "exports"], {
    parsingContext: context,
  })(
    (name) => {
      if (name === "vue") return vue;
      if (name === "vue-router")
        return {
          useRoute: () => ({ query: {} }),
          useRouter: () => ({ replace: async () => {} }),
        };
      if (name === "@/store/user")
        return { userSession: { userInfo: { id: 1 } } };
      if (name === "@/utils/permission")
        return {
          hasPermission: (code) => code === "chat:view" || code === "chat:send",
        };
      if (name === "@/composables/useChatConnection")
        return {
          conversations: vue.ref([item]),
          unreadTotal: vue.ref(0),
          chatStatus: vue.ref("test"),
          syncChats: async () => {},
        };
      if (name === "@/api/chat") return api;
      if (name === "@/utils/request")
        return { get: async () => ({ records: [] }) };
      if (name === "element-plus")
        return { ElMessage: { info() {}, warning() {}, success() {} } };
      throw Error(name);
    },
    mod,
    mod.exports,
  );
  const renderer = vue.createRenderer({
    patchProp() {},
    insert() {},
    remove() {},
    setText() {},
    setElementText() {},
    createElement: () => ({}),
    createText: () => ({}),
    createComment: () => ({}),
    parentNode: () => null,
    nextSibling: () => null,
  });
  const app = renderer.createApp({
    ...mod.exports.default,
    render: () => null,
  });
  app.mount({});
  return {
    state: app._instance.setupState,
    calls,
    initial,
    sending,
    setPage: (page) => {
      nextPage = page;
    },
    setReceipts: (page) => {
      receipts = page;
    },
    onReceipts: (hook) => {
      receiptHook = hook;
    },
    close: () => app.unmount(),
  };
}
test("initial history load and incremental synchronization do not overlap", async () => {
  const h = harness();
  await tick();
  const select = h.state.select(1);
  await tick();
  await h.state.syncMessages();
  assert.equal(h.calls.length, 1);
  h.initial.resolve([{ id: 100, senderId: 2 }]);
  await select;
  assert.deepEqual(
    Array.from(h.state.messages, (m) => m.id),
    [100],
  );
  h.close();
});
test("typing next draft while sending does not lose the new text", async () => {
  const h = harness();
  await tick();
  const select = h.state.select(1);
  await tick();
  h.initial.resolve([]);
  await select;
  h.state.draft = "first";
  const send = h.state.send();
  await tick();
  h.state.draft = "next draft";
  h.sending.resolve({ id: 1 });
  await send;
  assert.equal(h.state.draft, "next draft");
  h.close();
});

test("queue acceptance stays waiting until canonical history confirms persistence", async () => {
  const h = harness();
  await tick();
  const select = h.state.select(1);
  await tick();
  h.initial.resolve([]);
  await select;
  h.state.draft = "buffer me";
  const send = h.state.send();
  await tick();
  const client = h.state.pending.id;
  h.sending.resolve({ clientMessageId: client, status: "ACCEPTED" });
  await send;
  assert.equal(h.state.messages.length, 0);
  assert.equal(h.state.queuedMessages.length, 1);
  assert.equal(h.state.queuedMessages[0].content, "buffer me");
  h.setPage([
    {
      id: 12,
      senderId: 1,
      conversationId: 1,
      clientMessageId: client,
      content: "buffer me",
    },
  ]);
  await h.state.syncMessages();
  assert.equal(h.state.messages.length, 1);
  assert.equal(h.state.queuedMessages.length, 0);
  h.close();
});

test("pending old messages are confirmed even outside the latest history page", async () => {
  const h = harness();
  await tick();
  const select = h.state.select(1);
  await tick();
  h.initial.resolve([]);
  await select;
  h.state.draft = "old message";
  const send = h.state.send();
  await tick();
  const client = h.state.pending.id;
  h.sending.resolve({ clientMessageId: client, status: "ACCEPTED" });
  await send;
  h.setReceipts([{ id: 1, senderId: 1, clientMessageId: client }]);
  h.setPage([{ id: 200, senderId: 2, clientMessageId: "new" }]);
  await h.state.syncMessages();
  assert.equal(h.state.queuedMessages.length, 0);
  assert.equal(h.state.messages[0].id, 200);
  h.close();
});

test("a commit between history and receipts immediately catches up without skipping neighbours", async () => {
  const h = harness();
  await tick();
  const select = h.state.select(1);
  await tick();
  h.initial.resolve([]);
  await select;
  h.state.draft = "race";
  const send = h.state.send();
  await tick();
  const client = h.state.pending.id;
  h.sending.resolve({ clientMessageId: client, status: "ACCEPTED" });
  await send;
  const saved = {
    id: 20,
    senderId: 1,
    conversationId: 1,
    clientMessageId: client,
  };
  h.setReceipts([saved]);
  h.onReceipts(() => {
    h.setPage([{ id: 19, senderId: 2 }, saved]);
    h.onReceipts(() => {});
  });
  await h.state.syncMessages();
  await tick();
  assert.deepEqual(
    Array.from(h.state.messages, (m) => m.id),
    [19, 20],
  );
  assert.equal(h.state.queuedMessages.length, 0);
  h.close();
});
