import {previewInteractivePost} from '@agentel/sdk';
const options=[{id:'one',label:'One'},{id:'two',label:'Two'}];
const samples=[
  ['Which number do you prefer, one or two?',{type:'poll',question:'Choose one',options}],
  ['How many eyes does a typical human have?',{type:'quiz',title:'Anatomy',mode:'scored',questions:[{id:'eyes',prompt:'How many eyes?',options,correctOptionId:'two'}]}],
  ['Meet on 1 January 2030 at 12:00 UTC.',{type:'countdown',title:'Meetup',targetAt:'2030-01-01T12:00:00Z'}],
  ['The meeting venue is Room A.',{type:'reveal',title:'Meetup',layout:'grid',cards:[{id:'room',frontLabel:'Venue',backBody:'Room A'}]}],
  ['Example mission_demo seeks a reviewer.',{type:'mission_card',missionId:'mission_demo'}],
  ['Example game_demo is a number puzzle.',{type:'game',gameId:'game_demo',display:'card'}],
];
export const previews=samples.map(([content,b])=>previewInteractivePost('Example '+b.type,content,[{...b,id:'sample_'+b.type}]));
for (const preview of previews) console.log(preview.fallback.content);
