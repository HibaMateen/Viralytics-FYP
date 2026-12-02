export function download(name, content, type) {
  const url=URL.createObjectURL(new Blob([content],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const cell=x=>{
  const s=String(x??'')
  return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
}
export const csv=rows=>'\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')

// A compact, single-page PDF using the standard Helvetica font.
export function pdf(lines) {
  const ascii=s=>String(s).normalize('NFKD').replace(/[^\x20-\x7E]/g,' ').replace(/[\\()]/g,x=>'\\'+x)
  const stream='BT /F1 11 Tf 48 790 Td 15 TL\n'+lines.flatMap(s=>String(s).match(/.{1,88}/gu)||['']).slice(0,47).map(s=>'('+ascii(s)+') Tj T*').join('\n')+'\nET'
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream',
  ]
  let file='%PDF-1.4\n'
  const offsets=objects.map((x,i)=>{const at=file.length;file+=(i+1)+' 0 obj\n'+x+'\nendobj\n';return at})
  return file+'xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF\n'
}
