/* Editable defaults for the St. X basketball live desk. */
window.STX_STATS_CONFIG = Object.freeze({
  basketball: Object.freeze([
    {key:'twoMade',label:'2PT made',shortcut:'m'},
    {key:'threeMade',label:'3PT made',shortcut:'3'},
    {key:'ftMade',label:'Free throw made',shortcut:'f'},
    {key:'twoMiss',label:'2PT missed',shortcut:'x'},
    {key:'threeMiss',label:'3PT missed',shortcut:'shift+3'},
    {key:'ftMiss',label:'Free throw missed',shortcut:'shift+f'},
    {key:'offRebound',label:'Offensive rebound',shortcut:'r'},
    {key:'assist',label:'Assist',shortcut:'a'},
    {key:'steal',label:'Steal',shortcut:'s'},
    {key:'block',label:'Block',shortcut:'b'},
    {key:'turnover',label:'Turnover',shortcut:'t'},
    {key:'foul',label:'Personal foul',shortcut:'p'},
    {key:'defRebound',label:'Defensive rebound',shortcut:'e'}
  ]),
  controls: Object.freeze({jerseyEntry:'enter',lineupSlots:'1-5',undo:'z',redo:'shift+z',clock:'space',nextPeriod:'q',substitution:'u',help:'?',previousPlayer:'arrowleft',nextPlayer:'arrowright'})
});
