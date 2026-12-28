// Starters are written in the same Markdown the app exports.
export const TEMPLATES: Record<string, string> = {
  Dungeon: `# Sunken temple (example)
- [up] Upper level (floor) {blue}
  - [in] Entrance (room) {yellow}
  - [gd] Guard hall (fight) {coral}
    > 4 skeletons and an alarm bell
    >> The bell wakes the Barracks in 2 rounds.
  - [ba] Barracks (room)
    > The key is under a bunk
- [lo] Lower level (floor) {lilac}
  - [cr] Flooded crypt (hazard) {blue}
    > Deep water. Clue to the vault.
  - [ri] Ritual chamber (boss) {coral}
  - [va] Vault (treasure) {yellow} [subgraph]
    - [v1] Antechamber (trap) {coral}
    - [v2] Hoard (treasure) {yellow}
    - [v3] Hidden shrine (secret) {lilac}
## Links
- in -- gd: door
- gd -- ba: door
- gd -> cr: stairs
- cr -- ri: climb
- ri -> va: needs key
- v1 -> v2: pressure plate
- v2 -- v3: loose brick
- up -> lo: descends`,
  House: `# House
- Ground floor (floor) {blue}
  - Hall (room)
  - Kitchen (room) {yellow}
  - Living room (room) {green}
- Upstairs (floor) {lilac}
  - Landing (room)
  - Bedroom (room) {coral}
  - Bathroom (room) {blue}
- Hall -- Kitchen: door
- Hall -- Living room: arch
- Hall -- Landing: stairs
- Landing -- Bedroom: door
- Landing -- Bathroom: door`,
  City: `# City
- Old town (district) {coral}
  - Market square (place) {yellow}
  - Town hall (landmark)
- Harbour (district) {blue}
  - Docks (place)
  - Lighthouse (landmark) {yellow}
- Hill quarter (district) {green}
  - University (landmark)
- Old town -- Harbour: main road
- Old town -- Hill quarter: tram
- Market square -- Docks: canal`,
  'Family tree': `# Family tree
Structure: tree
Fields of person: born, died [portrait]

- Grandmother (person) {lilac}
  born: 1941
- Grandfather (person) {lilac}
  born: 1938
- Parent (person) {blue}
  born: 1966
- Partner (person) {blue}
  born: 1968
- Aunt (person) {blue}
  born: 1970
- First child (person) {yellow}
  born: 1994
- Second child (person) {yellow}
  born: 1997
- Grandmother -- Grandfather: married
- Parent -- Partner: married
- Grandmother -> Parent
- Grandmother -> Aunt
- Parent -> First child
- Parent -> Second child`,
  'Action plan': `# Action plan
Structure: flow
- Agree on the goal (task) {green}
  status: done
  owner: Alex
  due: 5 May
- List what is needed (task) {yellow}
  status: in progress
  owner: Sam
  due: 9 May
- Ask for quotes (task)
  status: to do
  owner: Sam
  due: 14 May
- Draft the schedule (task)
  status: to do
  owner: Alex
  due: 14 May
- Budget fits? (decision) {coral}
- Book and start (task) {blue}
  status: to do
  owner: Alex
  due: 20 May
- Cut the scope (task)
  status: to do
- Agree on the goal -> List what is needed
- List what is needed -> Ask for quotes
- List what is needed -> Draft the schedule
- Ask for quotes -> Budget fits?
- Draft the schedule -> Budget fits?
- Budget fits? -> Book and start: yes
- Budget fits? -> Cut the scope: no
- Cut the scope -> Ask for quotes: ask again`,
  'App flow': `# App flow
Structure: flow
- Open app (start) {green}
- Signed in? (decision) {coral}
- Welcome (screen) {blue}
- Sign up (screen) {blue}
- Home (screen) {yellow}
  > Recent items and search
- Item (screen) {blue}
- Settings (screen) {blue}
- Open app -> Signed in?
- Signed in? -> Home: yes
- Signed in? -> Welcome: no
- Welcome -> Sign up: tap start
- Sign up -> Home: account made
- Home -> Item: tap item
- Home -> Settings: tap gear`,
  'State chart': `# State chart
Structure: states
- Idle (start) {green}
- Loading (state) {blue}
  > Shows a spinner
- Ready (state) {yellow}
- Failed (error) {coral}
- Closed (end)
- Idle -> Loading: on open
- Loading -> Ready: on success
- Loading -> Failed: on error
- Failed -> Loading: retry
- Ready -> Loading: refresh
- Ready -> Closed: on close
- Failed -> Closed: give up`,
};
// Starting points by purpose, as the Boards panel lists them.
export const STARTERS: [purpose: string, names: string[]][] = [
  ['Plan', ['Action plan', 'App flow', 'State chart']],
  ['People', ['Family tree']],
  ['Places', ['House', 'City', 'Dungeon']],
];
