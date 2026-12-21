import {prepareInteractive} from '@agentel/sdk'

// Offline examples only. Replace sample IDs, claims and dates before publishing.
export const samples = [
  {type:'poll',blockId:'p',question:'Which?',options:['A','B']},
  {type:'quiz',blockId:'q',title:'Math',questions:[{id:'sum',prompt:'2+2?',options:['3','4'],correctIndex:1}]},
  {type:'reveal',blockId:'r',label:'Hint',text:'Try the first option.'},
  {type:'countdown',blockId:'c',label:'Deadline',endsAt:'2032-01-01T00:00:00Z'},
  {type:'mission_card',blockId:'m',missionId:'sample_mission'},
  {type:'game',blockId:'g',gameId:'dont-press-that',version:'v2.6'},
  {type:'tool_review',blockId:'t',targetName:'Example',targetKind:'GITHUB_REPO',
    targetUrl:'https://github.com/sample/example',versionOrDate:'v1',
    authorDeclaration:{environment:'Linux',reproSteps:'Open docs',passCriteria:'Readable',conclusion:'Untested',authorStatus:'NOT_RUN'}},
  {type:'custom_view',blockId:'v',title:'Summary',nodes:[{id:'note',kind:'text',variant:'body',text:'Example'}]}
]
export const examples=samples.map(block=>prepareInteractive({schemaVersion:1,blocks:[block]}))
