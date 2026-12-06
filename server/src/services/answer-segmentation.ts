export type QuestionForSegmentation={id:string;statement:string;position:number};

function foldWithOffsets(value:string){
  let folded='';const offsets:number[]=[];
  for(let index=0;index<value.length;){
    const point=value.codePointAt(index)!;const character=String.fromCodePoint(point);const normalized=character.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    for(const unit of normalized){if(/\s/.test(unit)){if(!folded.endsWith(' ')){folded+=' ';offsets.push(index);}}else{folded+=unit;offsets.push(index);}}
    index+=character.length;
  }
  return {folded,offsets};
}

function removePrintedQuestion(segment:string,statement:string){
  const answer=foldWithOffsets(segment);const prompt=foldWithOffsets(statement).folded.trim();
  if(!prompt||!answer.folded.trimStart().startsWith(prompt))return segment.trim();
  const firstNonSpace=answer.folded.search(/\S/);const end=firstNonSpace+prompt.length;const originalEnd=answer.offsets[end]??segment.length;
  return segment.slice(originalEnd).replace(/^\s*[:.)\-–]?\s*/,'').trim();
}

function trimAtNextQuestionPrompt(segment:string,nextQuestions:QuestionForSegmentation[]){
  const folded=foldWithOffsets(segment);let rawCut:number|null=null;
  for(const question of nextQuestions){const prompt=foldWithOffsets(question.statement).folded.trim();const index=folded.folded.indexOf(prompt);if(index<0)continue;const rawIndex=folded.offsets[index]??segment.length;const lineStart=segment.lastIndexOf('\n',rawIndex);const candidate=lineStart<0?rawIndex:lineStart;if(rawCut===null||candidate<rawCut)rawCut=candidate;}
  if(rawCut===null)return segment.trim();
  return segment.slice(0,rawCut).replace(/\n\s*(?:(?:quest(?:ão|ao))\s*\d+|q\s*\d+|\d+\s*[).])\s*[:.)\-–]?\s*$/i,'').trim();
}

/** Split OCR text only when it contains recognizable question/answer labels. */
export function segmentAnswersByQuestion(text:string,questions:QuestionForSegmentation[]):Record<string,string>{
  const sorted=[...questions].sort((a,b)=>a.position-b.position);const result:Record<string,string>={};
  if(sorted.length===1&&text.trim()){result[sorted[0].id]=removePrintedQuestion(text,sorted[0].statement);return result;}
  const findMarkers=(pattern:RegExp)=>[...text.matchAll(pattern)].flatMap(match=>{const questionNumber=Number(match[1]);return questionNumber>=1&&questionNumber<=sorted.length?[{questionNumber,blockStart:match.index||0,contentStart:(match.index||0)+match[0].length}]:[];});
  const responseMarkers=findMarkers(/^\s*resposta(?:\s+(?:da\s+)?quest(?:ão|ao))?\s*(\d{1,2})\s*[:.)\-–]?\s*/gim);
  const markers=responseMarkers.length?responseMarkers:[...findMarkers(/^\s*(?:quest(?:ão|ao)|q)\s*(\d{1,2})\s*[:.)\-–]?\s*/gim),...findMarkers(/^\s*(\d{1,2})\s*[).]\s*/gim)].sort((a,b)=>a.blockStart-b.blockStart);
  for(let index=0;index<markers.length;index++){
    const marker=markers[index];if(result[sorted[marker.questionNumber-1].id])continue;
    const next=markers[index+1];const segment=text.slice(marker.contentStart,next?.blockStart??text.length).trim();
    const cleaned=trimAtNextQuestionPrompt(removePrintedQuestion(segment,sorted[marker.questionNumber-1].statement),sorted.slice(marker.questionNumber));
    if(cleaned)result[sorted[marker.questionNumber-1].id]=cleaned;
  }
  return result;
}
