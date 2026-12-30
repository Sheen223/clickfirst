// Bait. A pretend crypto wallet and a watched clipboard, put into every page before it loads.
// The wallet is empty, has no keys and always says no. We only write down what the page asked for.
export const bait = (wire, practice) => `(() => {
  const send = window[${JSON.stringify(wire)}]; delete window[${JSON.stringify(wire)}]; if (!send) return;
  const J = JSON, tell = (kind, v) => { try { send(J.stringify({ kind, v }).slice(0, 8000)); } catch {} };
  const no = () => Object.assign(new Error('User rejected the request.'), { code: 4001 });
  const me = '0x' + '5afe'.repeat(10), hex = n => '0x' + n.toString(16); let on = false; const ears = {};
  const eth = { isMetaMask: true, chainId: '0x1', networkVersion: '1', selectedAddress: null, isConnected: () => true,
    on(e, f) { (ears[e] ||= []).push(f); return eth; }, removeListener() { return eth; }, once() { return eth; }, enable: () => eth.request({ method: 'eth_requestAccounts' }),
    async request({ method, params = [] } = {}) {
      if (method === 'eth_requestAccounts' || method === 'wallet_requestPermissions') { tell('connect'); on = true; eth.selectedAddress = me; (ears.accountsChanged || []).forEach(f => setTimeout(f, 0, [me])); return method === 'eth_requestAccounts' ? [me] : [{ parentCapability: 'eth_accounts' }]; }
      if (method === 'eth_accounts') return on ? [me] : [];
      if (method === 'eth_chainId') return '0x1'; if (method === 'net_version') return '1'; if (/^wallet_(switch|add)EthereumChain$/.test(method)) return null;
      if (method === 'eth_getBalance') return hex(2n * 10n ** 18n); if (method === 'eth_call') return '0x' + (10n ** 20n).toString(16).padStart(64, '0');
      if (method === 'eth_blockNumber') return hex(24000000); if (method === 'eth_gasPrice' || method === 'eth_maxPriorityFeePerGas') return hex(2e9); if (method === 'eth_estimateGas') return hex(90000); if (method === 'eth_getTransactionCount') return '0x5'; if (method === 'eth_getCode') return '0x';
      if (method === 'eth_sendTransaction' || method === 'eth_signTransaction') { tell('send', [params[0]]); throw no(); }
      if (method === 'wallet_sendCalls') { tell('send', params[0]?.calls || []); throw no(); }
      if (/^eth_signTypedData/.test(method)) { const d = params.find(p => typeof p === 'object' || /^\\s*\\{/.test(p)); tell('typed', typeof d === 'string' ? J.parse(d).primaryType : d?.primaryType); throw no(); }
      if (method === 'eth_sign') { tell('blank'); throw no(); } if (method === 'personal_sign') { tell('sign'); throw no(); }
      throw Object.assign(new Error('Not supported'), { code: 4200 });
    } };
  eth.send = (m, p) => typeof m === 'string' ? eth.request({ method: m, params: p }) : eth.request(m); eth.sendAsync = (m, cb) => eth.request(m).then(result => cb(null, { id: m.id, jsonrpc: '2.0', result }), cb);
  const key = { toString: () => 'SafeWa11et1111111111111111111111111111111111', toBase58: () => 'SafeWa11et1111111111111111111111111111111111', toBytes: () => new Uint8Array(32) };
  const sol = { isPhantom: true, publicKey: null, isConnected: false, on() { return sol; }, off() { return sol; }, async connect() { tell('connect'); sol.publicKey = key; sol.isConnected = true; return { publicKey: key }; }, async disconnect() {},
    async signMessage() { tell('sign'); throw no(); } };
  for (const m of ['signTransaction', 'signAllTransactions', 'signAndSendTransaction']) sol[m] = async () => { tell('solana'); throw no(); };
  const clip = { isPretend: undefined, async writeText(t) { tell('copy', String(t).slice(0, 2000)); }, async write(items) { for (const i of items) if (i.types.includes('text/plain')) tell('copy', (await (await i.getType('text/plain')).text()).slice(0, 2000)); }, async readText() { tell('peek'); return ''; }, async read() { tell('peek'); return []; } };
  if (${practice}) { eth.isPretend = true; clip.isPretend = true; }
  try { Object.defineProperty(window, 'ethereum', { value: eth, writable: true, configurable: true }); Object.defineProperty(window, 'solana', { value: sol, writable: true, configurable: true }); Object.defineProperty(window, 'phantom', { value: { solana: sol, ethereum: eth }, writable: true, configurable: true }); } catch {}
  try { Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => clip, configurable: true }); } catch {}
  const old = Document.prototype.execCommand; Document.prototype.execCommand = function (c, ...a) { if (/^(copy|cut)$/i.test(c)) { const e = document.activeElement, t = e && 'selectionStart' in e && e.value ? e.value.slice(e.selectionStart, e.selectionEnd) : String(getSelection()); if (t) tell('copy', t.slice(0, 2000)); } return old.call(this, c, ...a); };
  const set = DataTransfer.prototype.setData; DataTransfer.prototype.setData = function (t, v) { if (/text/i.test(t)) tell('copy', String(v).slice(0, 2000)); return set.call(this, t, v); };
  const card = () => dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: '350670db-19fa-4704-a166-e52e178b59d2', name: 'MetaMask', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', rdns: 'io.metamask' }, provider: eth }) }));
  addEventListener('eip6963:requestProvider', card); card(); setTimeout(() => dispatchEvent(new Event('ethereum#initialized')), 0);
})()`;

const COMMAND =
  /powershell|pwsh|\bmshta\b|\bcmd(\.exe)?\s*\/|\biex\b|invoke-(webrequest|expression|restmethod)|\b(curl|wget)\b[^\n]*\|\s*(sudo\s+)?(ba|z)?sh|certutil|rundll32|regsvr32|msiexec|bitsadmin|osascript|base64\s+(-d|--decode)|\\\\[\w.-]+@?\w*\\/i;
const TOLD_TO_RUN =
  /win(dows)?(\s*(key|button|logo))?\s*(\+|and)\s*(r|x)\b|ctrl\s*\+\s*v|⌘|paste (it|this|the)|run dialog|open (terminal|powershell|the command)/i;
const TAKE = 'It asked for permission to take all of one kind of coin from your wallet.',
  SEND = 'It tried to send your coins to someone else.';
function wallet(tx) {
  const d = String(tx?.data ?? tx?.input ?? '').toLowerCase(),
    f = d.slice(0, 10);
  let value = 0n;
  try {
    value = BigInt(tx?.value || 0);
  } catch {}
  const word = n => {
    try {
      return BigInt('0x' + d.slice(10 + n * 64, 74 + n * 64));
    } catch {
      return 0n;
    }
  };
  if (f === '0x095ea7b3' || f === '0x39509351')
    return word(1) === 0n
      ? null
      : word(1) >= 2n ** 96n
        ? TAKE
        : 'It asked for permission to take coins from your wallet.';
  if (f === '0xa22cb465')
    return word(1) === 0n ? null : 'It asked for permission to take a whole collection from your wallet.';
  if (f === '0xa9059cbb' || f === '0x23b872dd' || f === '0x42842e0e' || value > 0n) return SEND;
  return d.length > 2 ? "It asked you to approve something in your wallet that it didn't explain." : null;
}
// Turns what the bait wrote down into plain words. Ordinary code, no AI.
export function readTraps(events, text = '') {
  const out = [],
    add = (t, bad) => {
      if (t && !out.some(x => x.text === t)) out.push({ text: t, bad });
    };
  for (const { kind, v } of events) {
    if (kind === 'connect') add('It asked to connect to your crypto wallet. I gave it a pretend one.', false);
    if (kind === 'send' && Array.isArray(v)) for (const tx of v.slice(0, 20)) add(wallet(tx), true);
    if (kind === 'typed') {
      if (/permit|order|bulk/i.test(v)) add('It asked for a signature that lets it take coins from your wallet.', true);
      else add('It asked you to sign something in your wallet.', false);
    }
    if (kind === 'blank') add('It asked you to sign a blank cheque with your wallet.', true);
    if (kind === 'sign')
      add('It asked you to sign a message with your wallet. Some sites use that to log you in.', false);
    if (kind === 'solana') add('It asked you to approve a payment from your wallet.', false);
    if (kind === 'copy' && COMMAND.test(v)) {
      if (TOLD_TO_RUN.test(text))
        add(
          'It secretly copied a command and told you to paste it into your computer. That is how it would break in.',
          true
        );
      else add("It copied a computer command for you to paste. Don't run it unless you came here for it.", false);
    }
    if (kind === 'peek') add('It tried to read what you last copied.', false);
  }
  return out;
}
export const wantsSecretWords = page =>
  /(recovery|seed|secret|backup)[\s\w-]{0,12}(phrase|words)|\b(12|24)[ -]word/i.test(page.text) &&
  page.fields.length > 0;
export const WORDS = "It asked for your wallet's secret words. Anyone who has them can take everything.";
