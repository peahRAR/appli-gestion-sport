<template>
  <form class="flex flex-col gap-4" @submit.prevent="submitAlert">
    <div>
      <label :for="`alert-title${idSuffix}`" class="ui-label">Titre</label>
      <input :id="`alert-title${idSuffix}`" v-model.trim="newAlert.titre" type="text" required class="ui-input" />
    </div>
    <div>
      <label :for="`alert-content${idSuffix}`" class="ui-label">Message</label>
      <textarea :id="`alert-content${idSuffix}`" v-model="newAlert.contenu" rows="3" required class="ui-input"></textarea>
    </div>
    <div>
      <label :for="`alert-end${idSuffix}`" class="ui-label">Affichée jusqu'au</label>
      <input :id="`alert-end${idSuffix}`" v-model="newAlert.dateFin" type="date" required class="ui-input" />
    </div>
    <button type="submit" class="ui-btn ui-btn-primary w-full">
      <Icon :name="alert ? 'ph:floppy-disk' : 'ph:megaphone'" aria-hidden="true" />
      {{ alert ? "Enregistrer" : "Publier l'alerte" }}
    </button>
  </form>
</template>

<script>
// Sert à la création et, avec la prop `alert`, à la modification.
// La date de fin est enregistrée « AAAA-MM-JJ à minuit » sans fuseau : la
// relire à l'heure locale du téléphone redonne le bon jour, quel que soit le
// fuseau du serveur (Paris ou UTC).
function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default {
  props: { alert: { type: Object, default: null } },
  emits: ["new-alert", "save-alert"],
  data() {
    return { newAlert: this.fromAlert(this.alert) };
  },
  watch: {
    alert(a) {
      this.newAlert = this.fromAlert(a);
    },
  },
  computed: {
    // Deux formulaires peuvent coexister (création + modale) : ids distincts.
    idSuffix() {
      return this.alert ? `-edit-${this.alert.id}` : "";
    },
  },
  methods: {
    fromAlert(a) {
      return a
        ? { titre: a.titre || "", contenu: a.contenu || "", dateFin: toDateInput(a.dateFin) }
        : { titre: "", contenu: "", dateFin: "" };
    },
    submitAlert() {
      if (this.alert) {
        this.$emit("save-alert", this.alert.id, { ...this.newAlert });
        return;
      }
      this.$emit("new-alert", { ...this.newAlert });
      this.newAlert = this.fromAlert(null);
    },
  },
};
</script>
