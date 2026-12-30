// Pure calculations shared by the portfolio and research screens.
const Notebook = (() => {
  const closed = status => /^(closed|(?:thesis )?invalidated)$/i.test(status || '');
  function nextDate(day, days, status) {
    if (closed(status)) return null;
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + (Number(days) || 90));
    return date.toISOString().slice(0, 10);
  }

  // Quantity changes are valued at the transfer price. Repricing existing units
  // is market movement. A trade settles against tracked cash and is internal.
  function transaction(before, after, cash, execution) {
    const asset = after || before;
    const units = (after?.qty ?? 0) - (before?.qty ?? 0);
    if (!units && !cash) return null;
    if (cash && (!units || asset.type === 'Cash' || cash.type !== 'Cash' ||
        cash.price !== 1 || !(execution > 0) || !Number.isFinite(execution * units))) {
      throw Error('Change the security quantity and enter a positive trade price. Settle with a cash holding priced at ₹1.');
    }
    const amount = units * (cash ? execution : asset.price);
    if (cash && amount > cash.qty + 1e-8) throw Error('Insufficient cash. Record the contribution in your cash holding first.');
    return {
      name: asset.name, id: asset.id, units,
      kind: cash ? (units > 0 ? 'Purchase' : 'Sale') : (units > 0 ? 'Contribution' : 'Withdrawal'),
      price: cash ? execution : asset.price, external: cash ? 0 : amount,
      cashId: cash?.id, settlement: cash ? -amount : 0
    };
  }
  function change(previous, current) {
    if (!previous?.tracked || !current?.tracked || !Number.isFinite(previous.value) ||
        !Number.isFinite(current.value) || !Array.isArray(current.flows)) return null;
    const flow = current.flows.reduce((sum, event) => sum + event.external, 0);
    const move = current.value - previous.value - flow;
    return Math.abs(move) < 1e-8 ? 0 : move;
  }
  function performance(rows) {
    if (rows.some(row => !row.tracked || !Number.isFinite(row.value) || !Array.isArray(row.flows))) return null;
    let pnl = 0;
    return rows.map((row, i) => {
      if (i) pnl += change(rows[i - 1], row);
      return {date: row.date, value: pnl};
    });
  }
  function scenario(eps, growth, years, multiple, price) {
    if (![eps, growth, years, multiple].every(Number.isFinite) ||
        eps <= 0 || growth <= -100 || !Number.isInteger(years) || years < 1 || multiple <= 0) return null;
    const projected = eps * (1 + growth / 100) ** years;
    const implied = projected * multiple;
    const annual = price > 0 ? 100 * ((implied / price) ** (1 / years) - 1) : null;
    if (!Number.isFinite(implied) || implied <= 0 || (annual !== null && !Number.isFinite(annual))) return null;
    return {projected, implied, annual};
  }
  const normalize = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  function comparable(values) {
    return Boolean(normalize(values[0])) && values.every(x => normalize(x) === normalize(values[0]));
  }
  const bank = sector => /\bbanks?\b|banking|lender|nbfc|financial services|insurance/i.test(sector);
  return {closed, nextDate, transaction, change, performance, scenario, comparable, bank};
})();
if (typeof module !== 'undefined') module.exports = Notebook;
