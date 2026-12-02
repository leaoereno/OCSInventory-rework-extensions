window.OCS_EXTENSIONS = window.OCS_EXTENSIONS || {}

window.OCS_EXTENSIONS["relaynodes"] = {
	async register(api) {
		// i18n
		const fr = await fetch("/extensions/relaynodes/locales/fr.json").then((r) => r.json())
		api.mergeI18n("fr", fr)
		const en = await fetch("/extensions/relaynodes/locales/en.json").then((r) => r.json())
		api.mergeI18n("en", en)

		// Admin page listing every OCS Relay node and its live status
		const RelayNodesPageMod = await api.importModule("/extensions/relaynodes/components/RelayNodesPage.js")
		const RelayNodesPageComponent = await RelayNodesPageMod.createComponent(api)

		const AppLayout = api.getComponent("AppLayout")

		api.addRoute({
			path: "/configurations/relaynodes",
			name: "RelayNodes",
			component: RelayNodesPageComponent,
			meta: { layout: AppLayout, requireAuth: true },
		})

		// Alongside netgroup/snmp: it bridges the backend to an isolated
		// network subnet, same family of concern.
		api.addMenuChildItem("configurations", {
			headerKey: "relaynodes.title",
			link: "/configurations/relaynodes",
			route: "RelayNodes",
			column: "network",
		})
	},
}
