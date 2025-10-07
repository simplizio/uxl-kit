/**
 * @typedef {Object} IRAction
 * @property {string} type
 * @property {Object<string, any>} [args]
 */

/** @typedef {{ type:"track", event:string|null, props:Object<string,any> }} IRTrack */

/**
 * @typedef {Object} IRWhen
 * @property {"when"} type
 * @property {any} expr
 * @property {IRItem[]} items
 */

/**
 * @typedef {Object} IRArea
 * @property {"area"} type
 * @property {string|null} name
 * @property {any|null} layout
 * @property {IRItem[]} items
 */

/**
 * @typedef {Object} IRComponent
 * @property {"component"} type
 * @property {string} ctype
 * @property {string|null} [cid]
 * @property {Object<string, any>} props
 * @property {Object<string, any>} bind
 * @property {Array<{expr:any, items:IRItem[]}>} when
 * @property {Array<{event:string, actions:IRAction[]}>} on
 * @property {IRTrack[]} track
 * @property {IRItem[]} [children]
 */

/** @typedef {IRArea | IRComponent | IRWhen | IRTrack | {type:"on", event:string, actions:IRAction[]}} IRItem */

/**
 * @typedef {Object} IRTemplate
 * @property {"template"} type
 * @property {string} name
 * @property {IRItem[]} items
 */

/**
 * @typedef {Object} IRScreen
 * @property {"screen"} type
 * @property {string} name
 * @property {string|null} [extends]
 * @property {IRItem[]} items
 */

/**
 * @typedef {Object} IRDataInline
 * @property {"inline"} kind
 * @property {any} [value]
 */

/**
 * @typedef {Object} IRDataEndpoint
 * @property {"endpoint"} kind
 * @property {string} url
 */

/**
 * @typedef {Object} IRDataFixture
 * @property {"fixture"} kind
 * @property {any} [value]
 */

/** @typedef {IRDataInline | IRDataEndpoint | IRDataFixture} IRDataSource */

/**
 * @typedef {Object} IRAbVariant
 * @property {string} name
 * @property {number} weight
 * @property {IRItem[]} items
 */

/**
 * @typedef {Object} IRAb
 * @property {string|null} [name]
 * @property {"runtime"|"static"} selection
 * @property {IRAbVariant[]} variants
 */

/**
 * @typedef {Object} IRManifest
 * @property {Record<string, {kind:string, file:string, loc?:any}>} symbols
 * @property {Array<{from:string, to:string, kind?:string}>} [graph]
 */

/**
 * @typedef {Object} ProjectIR
 * @property {"ProjectIR"} type
 * @property {"0.1.0"} version
 * @property {Record<string, IRDataSource>} data
 * @property {Record<string, IRTemplate>} templates
 * @property {Record<string, IRScreen>} screens
 * @property {Record<string, Record<string,string>>} i18n
 * @property {Record<string, IRAb>} ab
 * @property {IRManifest} manifest
 */

// Псевдо-экспорт, чтобы файл можно было импортировать при желании.
export {};
