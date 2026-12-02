// Admin page: every OCS Relay node, its derived status (see RelayNode.status
// in the backend) and the controls an admin has over it. Reuses the core
// PageHeader and Datatable components, same as every other extension page.
export async function createComponent(api) {
	const PageHeader = api.getComponent("PageHeader");
	const Datatable = api.getComponent("Datatable");
	const Alert = api.getComponent("Alert");
	const Loader = api.getComponent("Loader");
	const RelayNodeModalMod = await api.importModule("/extensions/relaynodes/components/RelayNodeModal.js");
	const RelayNodeModal = RelayNodeModalMod.createComponent(api);

	const STATUS_VARIANTS = {
		healthy: "success",
		degraded: "warning",
		down: "danger",
	};

	return {
		name: "RelayNodesPage",
		components: { PageHeader, Datatable, Alert, Loader, RelayNodeModal },

		data() {
			return {
				loading: false,
				isbusy: false,
				rowdata: [],
				rowheader: [
					"name",
					"site",
					"external_ip",
					"internal_ip",
					"status",
					"active_connections",
					"version",
					"enabled",
					"last_heartbeat",
					"actions",
				],
				errored: false,
				errormsg: null,
				canview: false,
				canedit: false,
				candelete: false,
			};
		},

		methods: {
			checkPermissions() {
				this.canview = api.hasPermissions(["relaynodes_view_relaynode"]);
				this.canedit = api.hasPermissions(["relaynodes_change_relaynode"]);
				this.candelete = api.hasPermissions(["relaynodes_delete_relaynode"]);

				if (!this.canview) {
					this.errormsg = this.$t("message.dont_have_right_to_see");
					this.errored = true;
				}
			},

			async load() {
				this.loading = true;
				try {
					await this.fetchNodes();
				} finally {
					this.loading = false;
				}
			},

			async fetchNodes() {
				this.isbusy = true;
				try {
					const data = await this.$api.generic.get("/relaynodes/nodes/");
					const results = data?.results || data || [];
					this.rowdata = results.map((node) => ({
						...node,
						status: this.$t("relaynodes.status_" + node.status),
						__status_variant: STATUS_VARIANTS[node.status] || "secondary",
						enabled: node.enabled ? this.$t("generic.yes") : this.$t("generic.no"),
						__enabled_variant: node.enabled ? "success" : "secondary",
						last_heartbeat: node.last_heartbeat
							? new Date(node.last_heartbeat).toLocaleString(this.$i18n.locale)
							: this.$t("relaynodes.never"),
					}));
				} catch (e) {
					this.errormsg = e.message;
					this.errored = true;
				} finally {
					this.isbusy = false;
				}
			},

			async reloadDatatable() {
				await this.fetchNodes();
			},
		},

		async mounted() {
			this.checkPermissions();
			if (!this.canview) return;
			await this.load();
		},

		template: `
            <div id="relaynodes" class="container-xl">
                <PageHeader :page-title="$t('relaynodes.title')" />
                <div class="page-body">
                    <div class="card">
                        <div class="card-body">
                            <div v-if="errored">
                                <Alert
                                    :message="errormsg"
                                    :cols="true"
                                    variant="danger"
                                />
                            </div>

                            <div v-if="loading" class="ocs-loader">
                                <Loader />
                            </div>

                            <div v-else-if="canview">
                                <Datatable
                                    id="relaynodes-datatable"
                                    :rowdata="rowdata"
                                    :rowheader="rowheader"
                                    :isbusy="isbusy"
                                    title="relaynodes/nodes"
                                    translationkey="relaynodes."
                                    :badgecells="['status', 'enabled']"
                                    :candelete="candelete"
                                    @reload-datatable="reloadDatatable"
                                >
                                    <template v-slot:cell(firstActions)="slotProps">
                                        <RelayNodeModal
                                            v-if="canedit"
                                            :id="slotProps.row.item.id"
                                            @reload-datatable="reloadDatatable"
                                        />
                                    </template>
                                </Datatable>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `,
	};
}
