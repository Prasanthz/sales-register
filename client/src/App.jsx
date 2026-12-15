import { useEffect, useState } from "react";
import Papa from "papaparse";
const money = n => "₹" + n.toLocaleString("en-IN");

export default function App() {
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState({ product: "", date: "", page: 1 });
  const [dateText, setDateText] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);

  const upload = e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) setMessage("");
    if (!file || !window.confirm("Replace all current records with this file?")) return;
    setMessage(`Uploading ${file.name}...`);
    Papa.parse(file, { header: true, skipEmptyLines: true, complete: async ({ data }) => {
      try {
        const r = await fetch("/api/upload", { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        const out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setMessage(`Uploaded file: ${file.name} (${out.inserted} records)`);
        setFilter({ product: "", date: "", page: 1 });
        setDateText("");
        setVersion(v => v + 1);
      } catch (err) { setMessage(`Upload failed for ${file.name}. ` + err.message); }
    } });
  };

  useEffect(() => {
    fetch("/api/products").then(r => r.json()).then(setProducts)
      .catch(() => setError("Cannot reach the server. Start it and reload."));
  }, [version]);

  useEffect(() => {
    const stop = new AbortController();
    fetch("/api/sales?" + new URLSearchParams(filter), { signal: stop.signal })
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => { setData(d); setError(""); })
      .catch(e => e.name !== "AbortError" && setError("Could not load sales. Check the server."));
    return () => stop.abort();
  }, [filter, version]);

  const change = patch => setFilter({ ...filter, page: 1, ...patch });
  const typeDate = e => {
    const text = e.target.value;
    setDateText(text);
    const m = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    change({ date: m ? `${m[3]}-${m[2]}-${m[1]}` : "" });
  };
  const pages = data ? Math.max(1, Math.ceil(data.count / 50)) : 1;

  return (
    <main>
      <h1>Sales register</h1>
      <p><label>Upload a CSV file <input type="file" accept=".csv" onChange={upload} /></label> {message}</p>
      <div className="bar">
        <label>Product
          <select value={filter.product} onChange={e => change({ product: e.target.value })}>
            <option value="">All products</option>
            {products.map(p => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>Purchase date
          <span className="datebox">
            <input type="text" placeholder="dd-mm-yyyy" maxLength="10" value={dateText} onChange={typeDate} />
            <button type="button" aria-label="Open calendar"
              onClick={e => e.currentTarget.nextElementSibling.showPicker()}>📅</button>
            <input className="hidden-date" type="date" tabIndex="-1" aria-hidden="true" value={filter.date} onChange={e => {
              const d = e.target.value;
              setDateText(d ? d.split("-").reverse().join("-") : "");
              change({ date: d });
            }} />
          </span>
        </label>
        <button onClick={() => { setDateText(""); change({ product: "", date: "" }); }}>Clear filters</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && <>
        <p><b>{data.count}</b> purchases, sales <b>{money(data.total)}</b>, profit <b>{money(data.profit)}</b></p>
        <div className="scroll"><table>
          <thead><tr>{["Customer", "Phone", "Product", "Date", "Vendor", "Qty", "Rate", "Total", "Profit"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{data.rows.map(s => <tr key={s._id}>
            <td>{s.customerName}</td><td>{s.customerPhone}</td><td>{s.productName}</td>
            <td>{s.purchaseDate.slice(0, 10)}</td><td>{s.vendor}</td><td>{s.quantity}</td>
            <td>{money(s.rate)}</td><td>{money(s.total)}</td><td>{money(s.profit)}</td>
          </tr>)}</tbody>
        </table></div>
        {!data.count && <p>No purchases match. Try another date or product.</p>}
        <button disabled={filter.page === 1} onClick={() => change({ page: filter.page - 1 })}>Previous</button>
        <span> Page {filter.page} of {pages} </span>
        <button disabled={filter.page >= pages} onClick={() => change({ page: filter.page + 1 })}>Next</button>
      </>}
    </main>
  );
}
