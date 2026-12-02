// Edit-only: a relay row is created by the relay itself registering (see
// RelayNodeViewSet.create in the backend), never from this UI. What an
// admin manages here is exactly what the relay's own control loop reads
// back on its next heartbeat: enabled, allowed_source_subnets, site.
export function createComponent(api) {
	const Alert = api.getComponent("Alert");
	const Loader = api.getComponent("Loader");

	return {
		name: "RelayNodeModal",
		components: { Alert, Loader },

		props: {
			id: { type: [String, Number], required: true },
		},

		data() {
			return {
				node: null,
				site: "",
				enabled: true,
				subnets: [""],
				errormsg: null,
				errored: false,
				loading: true,
				savingchanges: false,
				saveerror: false,
				saveerrormsg: null,
				savewithsuccess: false,
				nodemodal: false,
			};
		},

		watch: {
			savewithsuccess: function () {
				setTimeout(() => {
					this.nodemodal = false;
					this.savewithsuccess = false;
					this.$emit("reloadDatatable");
				}, 500);
			},
		},

		methods: {
			addSubnetField() {
				this.subnets.push("");
			},

			removeSubnetField(index) {
				this.subnets.splice(index, 1);
				if (!this.subnets.length) {
					this.subnets.push("");
				}
			},

			async openModal() {
				this.errormsg = null;
				this.errored = false;
				this.saveerror = false;
				this.saveerrormsg = null;
				this.nodemodal = true;
				await this.loadNode();
			},

			async loadNode() {
				try {
					this.loading = true;
					const { data } = await api.http.get(`/relaynodes/nodes/${this.id}/`);
					this.node = data;
					this.site = data.site || "";
					this.enabled = data.enabled;
					this.subnets = data.allowed_source_subnets?.length
						? [...data.allowed_source_subnets]
						: [""];
				} catch (e) {
					this.errormsg = e.response?.data?.detail || e.message;
					this.errored = true;
				} finally {
					this.loading = false;
				}
			},

			onSubmit(event) {
				event.preventDefault();
				this.savingchanges = true;

				const payload = {
					site: this.site,
					enabled: this.enabled,
					allowed_source_subnets: this.subnets
						.map((s) => s.trim())
						.filter((s) => s.length > 0),
				};

				api.http
					.patch(`/relaynodes/nodes/${this.id}/`, payload)
					.then(() => {
						this.savewithsuccess = true;
						this.saveerror = false;
						this.saveerrormsg = null;
					})
					.catch((e) => {
						this.saveerrormsg = e.response?.data?.detail || e.message;
						this.saveerror = true;
						this.savewithsuccess = false;
					})
					.finally(() => {
						this.savingchanges = false;
					});
			},
		},

		template: `
            <div id="relaynode-modal">
                <button
                    type="button"
                    :title="$t('relaynodes.edit_node')"
                    class="btn btn-ghost-dark"
                    @click="openModal"
                >
                    <font-awesome-icon :icon="['fas', 'pencil']" />
                </button>

                <div v-if="nodemodal" class="modal-backdrop fade show"></div>
                <div v-if="nodemodal" class="modal d-block" tabindex="-1" role="dialog">
                    <div class="modal-dialog modal-lg modal-dialog-centered" role="document">
                        <div class="modal-content">
                            <div class="modal-header">
                                <h5 class="modal-title">
                                    {{ $t('relaynodes.edit_node') }}
                                    <span
                                        v-if="savingchanges"
                                        class="spinner-border spinner-border-sm ms-2"
                                        role="status"
                                        aria-hidden="true"
                                    ></span>
                                    <font-awesome-icon
                                        v-if="savewithsuccess"
                                        :icon="['fas', 'check']"
                                        color="green"
                                        class="ms-2"
                                    />
                                    <font-awesome-icon
                                        v-if="saveerror"
                                        :icon="['fas', 'xmark']"
                                        color="red"
                                        class="ms-2"
                                    />
                                </h5>
                                <button
                                    type="button"
                                    class="btn-close"
                                    aria-label="Close"
                                    @click="nodemodal = false"
                                ></button>
                            </div>
                            <div class="modal-body">
                                <Alert
                                    v-if="saveerror || errored"
                                    :message="saveerror ? saveerrormsg : errormsg"
                                    variant="danger"
                                />

                                <div v-if="loading" class="ocs-loader">
                                    <Loader />
                                </div>

                                <template v-else-if="node">
                                    <dl class="row">
                                        <dt class="col-sm-4">{{ $t('relaynodes.name') }}</dt>
                                        <dd class="col-sm-8">{{ node.name }}</dd>
                                        <dt class="col-sm-4">{{ $t('relaynodes.external_ip') }}</dt>
                                        <dd class="col-sm-8">{{ node.external_ip }}</dd>
                                        <dt class="col-sm-4">{{ $t('relaynodes.internal_ip') }}</dt>
                                        <dd class="col-sm-8">{{ node.internal_ip }}</dd>
                                        <dt class="col-sm-4">{{ $t('relaynodes.version') }}</dt>
                                        <dd class="col-sm-8">{{ node.version || '-' }}</dd>
                                    </dl>

                                    <form @submit="onSubmit">
                                        <div class="row">
                                            <div class="col-md-8 mb-3">
                                                <label class="form-label" for="site">{{ $t('relaynodes.site') }}</label>
                                                <input
                                                    id="site"
                                                    class="form-control"
                                                    v-model="site"
                                                    type="text"
                                                />
                                            </div>
                                            <div class="col-md-4 mb-3">
                                                <label class="form-label">{{ $t('relaynodes.enabled') }}</label>
                                                <div>
                                                    <label class="form-check form-switch">
                                                        <input
                                                            id="enabled"
                                                            class="form-check-input"
                                                            type="checkbox"
                                                            v-model="enabled"
                                                        />
                                                    </label>
                                                </div>
                                            </div>
                                        </div>

                                        <div class="row">
                                            <div class="col mb-3">
                                                <label class="form-label">{{ $t('relaynodes.allowed_source_subnets') }}</label>
                                                <div
                                                    v-for="(subnet, index) in subnets"
                                                    :key="index"
                                                    class="d-flex align-items-center gap-2 mb-2"
                                                >
                                                    <input
                                                        class="form-control"
                                                        style="height: 2.25rem;"
                                                        v-model="subnets[index]"
                                                        type="text"
                                                        placeholder="10.24.127.0/24"
                                                    />
                                                    <button
                                                        v-if="index === subnets.length - 1"
                                                        type="button"
                                                        class="btn btn-outline-secondary"
                                                        style="height: 2.25rem; padding-top: 0; padding-bottom: 0;"
                                                        :title="$t('relaynodes.add_subnet')"
                                                        @click="addSubnetField"
                                                    >
                                                        <font-awesome-icon :icon="['fas', 'plus']" />
                                                    </button>
                                                    <button
                                                        v-if="subnets.length > 1"
                                                        type="button"
                                                        class="btn btn-outline-danger"
                                                        style="height: 2.25rem; padding-top: 0; padding-bottom: 0;"
                                                        :title="$t('relaynodes.remove_subnet')"
                                                        @click="removeSubnetField(index)"
                                                    >
                                                        <font-awesome-icon :icon="['fas', 'xmark']" />
                                                    </button>
                                                </div>
                                                <div class="form-hint">{{ $t('relaynodes.allowed_source_subnets_hint') }}</div>
                                            </div>
                                        </div>

                                        <div class="d-flex justify-content-center gap-2">
                                            <button type="submit" class="btn btn-success">
                                                {{ $t('generic.save') }}
                                            </button>
                                        </div>
                                    </form>
                                </template>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `,
	};
}
