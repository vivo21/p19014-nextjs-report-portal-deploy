"use client";

import { useState } from "react";

export default function LoginPage() {
  const [empId, setEmpId] = useState("E1001");
  const [msg, setMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ emp_id: empId })
    });
    if (res.ok) {
      window.location.href = "/reports/ops";
    } else {
      const j = await res.json().catch(() => ({ error: "登录失败" }));
      setMsg(j.error ?? "登录失败");
    }
  }

  return (
    <main className="shell">
      <header className="brandbar">
        <img src="/logo.svg" alt="报表门户标识" />
        <h1>报表门户 · 登录</h1>
      </header>
      <form className="loginbox" onSubmit={onSubmit}>
        <label htmlFor="emp">工号</label>
        <input id="emp" value={empId} onChange={(e) => setEmpId(e.target.value)} />
        <button type="submit">登录</button>
        {msg ? <p className="muted">{msg}</p> : null}
      </form>
    </main>
  );
}
