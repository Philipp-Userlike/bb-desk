# diff

Every diff on a card, of code or of text, readable on a phone in dark and light: what goes in red, what comes in green, the changed words marked. Code goes in as a unified diff; a text that changes (a rule, a skill, a message) as old and new.

Code, as `git diff` writes it: each line begins with `+`, `-` or a space; git's header lines are left out by themselves. Escape `<` and `&`. `data-file` is the line on top. A line that begins with `@@` or `…` starts another place in the same file; what stands after it is shown. Give each file its own `<pre>`. Long lines wrap under their own indentation, indentation that all lines share is left out, and long unchanged stretches are folded. Code without a change goes in the same way, each line with a space in front.

```html
<pre class="k-diff" data-file="shop/cart.py">
 def total(cart):
-    return sum(i.price for i in cart.items)
+    return sum(i.price * i.count for i in cart.items)
@@ def checkout(cart)
+    if not cart.items:
+        raise EmptyCart()
</pre>
```

Text, sentence by sentence: unchanged text is folded, and a switch shows the new or the old text whole.

```html
<div class="k-diff">
  <div data-old>The whole old text. The sentence that changes. The rest.</div>
  <div data-new>The whole new text. The sentence after the change. The rest.</div>
</div>
```

For a text that is only added, give the text around it in both.

```css
.k-diff{display:block}
.k-diff>[data-old],.k-diff>[data-new]{display:none}
.k-diff-tabs{display:flex;gap:2px;padding:2px;border-radius:10px;background:var(--surface-recessed,var(--muted));margin-bottom:10px}
.k-diff-tabs button{flex:1;min-height:34px;border:0;border-radius:8px;background:none;font-size:13px;font-weight:600;color:var(--muted-foreground);cursor:pointer}
.k-diff-tabs button[aria-pressed=true]{background:var(--background);color:var(--foreground);box-shadow:0 0 0 1px var(--border)}
.k-diff-text{white-space:pre-wrap;font-size:15px;line-height:1.5}
.k-diff-part{position:relative;margin:0 0 6px;padding:7px 10px 7px 27px;border-radius:9px;font-size:15px;line-height:1.48;white-space:pre-wrap}
.k-diff-part::before{position:absolute;left:10px;font-weight:700}
.k-diff-out{background:color-mix(in srgb,var(--diff-removed,#f87171) 13%,transparent)}
.k-diff-out::before{content:"−";color:var(--diff-removed,#f87171)}
.k-diff-in{background:color-mix(in srgb,var(--diff-added,#34d399) 13%,transparent)}
.k-diff-in::before{content:"+";color:var(--diff-added,#34d399)}
.k-diff-out mark{background:color-mix(in srgb,var(--diff-removed,#f87171) 25%,transparent);color:inherit;border-radius:3px}
.k-diff-in mark{background:color-mix(in srgb,var(--diff-added,#34d399) 22%,transparent);color:inherit;border-radius:3px}
.k-diff-same{display:block;width:100%;border:0;background:none;text-align:left;margin:0 0 6px;padding:3px 10px 3px 27px;font-size:14px;line-height:1.45;color:var(--muted-foreground);cursor:pointer;white-space:pre-wrap}
.k-diff-code{margin:8px 0 14px;border:1px solid var(--border);border-radius:10px;overflow:hidden;font:12.5px/1.55 var(--font-mono,ui-monospace,Menlo,monospace);color:var(--foreground);text-align:left}
.k-diff-file{display:flex;gap:10px;align-items:baseline;padding:7px 10px;border-bottom:1px solid var(--border);background:var(--surface-recessed,var(--muted));font-size:12px;line-height:1.4}
.k-diff-file span{flex:1;min-width:0;overflow-wrap:anywhere}
.k-diff-file b{font-weight:600;white-space:nowrap}
.k-diff-code .k-diff-n{color:var(--diff-added,#34d399)}.k-diff-code .k-diff-o{color:var(--diff-removed,#f87171)}
.k-diff-line{position:relative;min-height:1.55em;padding:0 8px 0 calc(24px + var(--in,0)*1ch);text-indent:calc(var(--in,0)*-1ch);white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;border-left:3px solid transparent}
.k-diff-line::before{position:absolute;left:7px;text-indent:0;font-weight:700}
.k-diff-line.k-diff-out{border-left-color:var(--diff-removed,#f87171)}
.k-diff-line.k-diff-in{border-left-color:var(--diff-added,#34d399)}
.k-diff-at,.k-diff-fold{display:block;box-sizing:border-box;width:100%;margin:0;padding:4px 10px 4px 27px;border:0;border-top:1px dashed var(--border);border-bottom:1px dashed var(--border);background:none;color:var(--muted-foreground);font:inherit;text-align:left;overflow-wrap:anywhere}
.k-diff-file+.k-diff-at,.k-diff-at:first-child{border-top:0}
.k-diff-fold{min-height:36px;cursor:pointer}
.k-diff-same.shut{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
```

```js
function split(t){return t.trim().split(/(?<=[.!?…]["”»)]?)\s+|\n+/).filter(Boolean)}
function lcs(a,b){var n=a.length,m=b.length,L=[],i,j;for(i=0;i<=n;i++)L.push(new Uint16Array(m+1));for(i=n-1;i>=0;i--)for(j=m-1;j>=0;j--)L[i][j]=a[i]===b[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);var o=[];i=j=0;while(i<n&&j<m){if(a[i]===b[j]){o.push(["=",a[i]]);i++;j++}else if(L[i+1][j]>=L[i][j+1])o.push(["-",a[i++]]);else o.push(["+",b[j++]])}while(i<n)o.push(["-",a[i++]]);while(j<m)o.push(["+",b[j++]]);return o}
function el(t,c,x){var e=document.createElement(t);e.className=c;if(x!=null)e.textContent=x;return e}
function words(e,ops,sign){ops.forEach(function(o){if(o[0]!=="="&&o[0]!==sign)return;var last=e.lastChild;if(o[0]==="=")e.appendChild(document.createTextNode(o[1]));else if(last&&last.tagName==="MARK")last.textContent+=o[1];else{var m=document.createElement("mark");m.textContent=o[1];e.appendChild(m)}})}
function code(pre){
  var raw=pre.textContent.replace(/^\n/,"").replace(/^(?:diff --git .*\n(?:(?!--- |@@).*\n)*)?--- .*\n\+\+\+ .*\n/gm,"").replace(/\s+$/,"").split("\n"),any=raw.some(function(l){return/^[-+]/.test(l)});
  var lines=raw.map(function(l){
    if(/^(@@|…)/.test(l))return{k:"@",t:l.replace(/^@@ -[\d,]+ \+[\d,]+ @@/,"").replace(/^@@|@@$/g,"").trim()||"…"};
    return any&&/^[-+ ]/.test(l)?{k:l[0],t:l.slice(1)}:{k:" ",t:l}});
  var pad=function(t){return/^\s*/.exec(t)[0]},shared=null;
  lines.forEach(function(l){if(l.k==="@"||!l.t.trim())return;var p=pad(l.t);if(shared===null)shared=p;while(p.indexOf(shared)!==0)shared=shared.slice(0,-1)});
  lines.forEach(function(l){if(l.k!=="@")l.t=l.t.indexOf(shared)===0?l.t.slice(shared.length):l.t.trim()});
  var box=el("div","k-diff-code"),count=function(k){return lines.filter(function(l){return l.k===k}).length},n=count("+"),o=count("-"),file=pre.getAttribute("data-file");
  if(file){var h=el("div","k-diff-file");var name=el("span","",file);breaks(name);h.appendChild(name);if(n)h.appendChild(el("b","k-diff-n","+"+n));if(o)h.appendChild(el("b","k-diff-o","−"+o));box.appendChild(h)}
  function row(l,ops){var e=el("div","k-diff-line"+(l.k==="+"?" k-diff-in":l.k==="-"?" k-diff-out":""));e.style.setProperty("--in",Math.min(20,pad(l.t).replace(/\t/g,"    ").length+2));if(ops)words(e,ops,l.k);else e.textContent=l.t;breaks(e);return e}
  // The indentation never stands alone on a line, and a long word breaks after a dot, bracket, comma, slash or underscore.
  function breaks(e){e.normalize();var first=e.firstChild&&(e.firstChild.firstChild||e.firstChild);if(first)first.textContent=first.textContent.replace(/^[ \t]+/,function(x){return x.replace(/\t/g,"    ").replace(/ /g,"\u00a0")});
    var long=/\S{25,}/.test(e.textContent.replace(/^\u00a0+/,"")),w=document.createTreeWalker(e,4),all=[];if(!long)return;while(w.nextNode())all.push(w.currentNode);
    all.forEach(function(t){var bits=t.textContent.split(/(?<=[.(,\/_])(?=[^\s.)])/);if(bits.length<2)return;var f=document.createDocumentFragment();bits.forEach(function(b,i){if(i)f.appendChild(document.createElement("wbr"));f.appendChild(document.createTextNode(b))});t.replaceWith(f)})}
  var toks=function(t){return t.match(/[^\W\d_]+|\d+|\s+|[^\s]/g)||[]};
  function pair(a,b){var w=lcs(toks(a.t),toks(b.t)),same=0;w.forEach(function(x){if(x[0]==="=")same+=x[1].trim().length});return same>=.5*Math.max(a.t.replace(/\s/g,"").length,b.t.replace(/\s/g,"").length)?w:null}
  for(var i=0;i<lines.length;){
    if(lines[i].k==="@"){box.appendChild(el("div","k-diff-at",lines[i++].t));continue}
    var same=[],out=[],inn=[];
    while(i<lines.length&&lines[i].k===" ")same.push(lines[i++]);
    if(same.length>9&&n+o){(function(mid){same.slice(0,3).forEach(function(l){box.appendChild(row(l))});var f=el("button","k-diff-fold",mid.length+" unchanged lines");f.type="button";f.onclick=function(){mid.forEach(function(l){box.insertBefore(row(l),f)});f.remove()};box.appendChild(f);same.slice(-3).forEach(function(l){box.appendChild(row(l))})})(same.slice(3,-3))}
    else same.forEach(function(l){box.appendChild(row(l))});
    while(i<lines.length&&lines[i].k==="-")out.push(lines[i++]);
    while(i<lines.length&&lines[i].k==="+")inn.push(lines[i++]);
    var w=out.map(function(l,j){return inn[j]?pair(l,inn[j]):null});
    out.forEach(function(l,j){box.appendChild(row(l,w[j]))});inn.forEach(function(l,j){box.appendChild(row(l,w[j]))})}
  pre.replaceWith(box)}
document.querySelectorAll("pre.k-diff").forEach(code);
document.querySelectorAll(".k-diff").forEach(function(box){
  var oldT=box.querySelector("[data-old]").textContent.trim(),newT=box.querySelector("[data-new]").textContent.trim();
  var view=el("div","k-diff-view"),tabs=el("div","k-diff-tabs");
  function draw(which){view.textContent="";if(which!=="diff"){view.appendChild(el("div","k-diff-text",which==="new"?newT:oldT));return}
    var ops=lcs(split(oldT),split(newT)),i=0;
    while(i<ops.length){var same=[],out=[],inn=[];while(i<ops.length&&ops[i][0]==="=")same.push(ops[i++][1]);
      if(same.length){var s=el("button","k-diff-same shut",same.join(" "));s.type="button";s.title="Unchanged";s.onclick=function(){this.classList.toggle("shut")};view.appendChild(s)}
      while(i<ops.length&&ops[i][0]!=="="){(ops[i][0]==="-"?out:inn).push(ops[i][1]);i++}
      var a=out.join(" "),b=inn.join(" "),w=a&&b?lcs(a.match(/\s+|[^\s]+/g)||[],b.match(/\s+|[^\s]+/g)||[]):null,like=w?w.filter(function(o){return o[0]==="="&&o[1].trim()}).length/Math.max(1,Math.min((a.match(/\S+/g)||[]).length,(b.match(/\S+/g)||[]).length)):0;
      if(a){var d=el("div","k-diff-part k-diff-out");if(like>.6)words(d,w,"-");else d.textContent=a;view.appendChild(d)}
      if(b){var n=el("div","k-diff-part k-diff-in");if(like>.6)words(n,w,"+");else n.textContent=b;view.appendChild(n)}}}
  [["diff","Change"],["new","New text"],["old","Old text"]].forEach(function(t){var b=el("button","",t[1]);b.type="button";b.setAttribute("aria-pressed",String(t[0]==="diff"));b.onclick=function(){tabs.querySelectorAll("button").forEach(function(x){x.setAttribute("aria-pressed",String(x===b))});draw(t[0])};tabs.appendChild(b)});
  if(!box.hasAttribute("data-plain"))box.appendChild(tabs);box.appendChild(view);draw("diff")});
```

`data-plain` on the `k-diff` leaves the switch out (several small diffs on one card).
