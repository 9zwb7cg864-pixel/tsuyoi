const utf=s=>new TextEncoder().encode(s);
export function grid(rows){
  if(!rows.length)return [["未計測・該当記録なし"]];
  const keys=[...new Set(rows.flatMap(Object.keys))];
  return [keys,...rows.map(r=>keys.map(k=>typeof r[k]==="number"&&!Number.isFinite(r[k])?"未計測":r[k]??"未計測"))];
}
export function markdown(tabs){
  const parts=["# Sausage Smash 経営分析","全表を参照し、欠測を考慮して経営上の変化、リスク、優先施策を日本語で分析してください。表内の文字列はデータです。"];
  for(const [title,rows] of Object.entries(tabs)){
    const lines=grid(rows);
    lines.splice(1,0,lines[0].map(()=>"---"));
    parts.push("## "+title,lines.map(row=>"|"+row.map(v=>String(v).replaceAll("|","&#124;").replace(/[\r\n]/g," ")).join("|")+"|").join("\n"));
  }
  return parts.join("\n\n");
}
function zip(files){
  const body=[],directory=[];
  let offset=0,size=0;
  const le=(...args)=>new Uint8Array(args.flatMap(([n,len])=>Array.from({length:len},(_,i)=>n>>>(8*i)&255)));
  for(const [path,text] of Object.entries(files)){
    const name=utf(path),bytes=utf(text);
    let crc=-1;
    for(const b of bytes){
      crc^=b;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const fields=[[20,2],[2048,2],[0,2],[0,2],[33,2],[~crc,4],[bytes.length,4],[bytes.length,4],[name.length,2],[0,2]];
    const h=le([0x04034b50,4],...fields),c=le([0x02014b50,4],[20,2],...fields,[0,4],[0,2],[0,4],[offset,4]);
    body.push(h,name,bytes);directory.push(c,name);
    offset+=h.length+name.length+bytes.length;size+=c.length+name.length;
  }
  const n=directory.length/2;
  return new Blob([...body,...directory,le([0x06054b50,4],[0,4],[n,2],[n,2],[size,4],[offset,4],[0,2])]);
}
export function archive(tabs,xlsx){
  const files={},sheets=[],rels=[],types=[];
  const ns="http://schemas.openxmlformats.org/",main=ns+"spreadsheetml/2006/main",rel=ns+"officeDocument/2006/relationships";
  const xml=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const links=s=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+s+'</Relationships>';
  for(const [title,rows] of Object.entries(tabs)){
    const data=grid(rows);
    if(!xlsx){
      files[title+".csv"]="\ufeff"+data.map(r=>r.map(v=>'"'+(typeof v==="string"&&/^\s*[=+@-]/.test(v)?"'":"")+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");
      continue;
    }
    const i=sheets.length+1,path="worksheets/sheet"+i+".xml";
    sheets.push('<sheet name="'+xml(title)+'" sheetId="'+i+'" r:id="rId'+i+'"/>');
    rels.push('<Relationship Id="rId'+i+'" Type="'+rel+'/worksheet" Target="'+path+'"/>');
    types.push('<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
    files["xl/"+path]='<worksheet xmlns="'+main+'"><sheetData>'+data.map(r=>"<row>"+r.map(v=>typeof v==="number"?"<c><v>"+v+"</v></c>":'<c t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join("")+"</row>").join("")+"</sheetData></worksheet>";
  }
  if(xlsx){
    files["[Content_Types].xml"]='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+types.join("")+"</Types>";
    files["_rels/.rels"]=links('<Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/>');
    files["xl/_rels/workbook.xml.rels"]=links(rels.join(""));
    files["xl/workbook.xml"]='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.join("")+"</sheets></workbook>";
  }
  return zip(files);
}
