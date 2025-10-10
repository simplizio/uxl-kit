export async function fromGitHub({ owner, repo, ref = "main", token }) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const t = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
        { headers }
    );
    if (!t.ok) throw new Error(`GitHub trees failed: ${t.status}`);
    const { tree } = await t.json();

    const files = {};
    const uxls = tree.filter(x => x.type === "blob" && /\.uxl$/i.test(x.path));
    for (const it of uxls) {
        const r = await fetch(
            `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref)}/${it.path}`,
            { headers }
        );
        if (!r.ok) throw new Error(`Raw fetch failed: ${it.path}`);
        files[it.path] = await r.text();
    }
    return files;
}
