<template>
  <form class="flex flex-col gap-4" @submit.prevent="submitAlert">
    <div>
      <label for="alert-title" class="ui-label">Titre</label>
      <input id="alert-title" v-model.trim="newAlert.titre" type="text" required class="ui-input" />
    </div>
    <div>
      <label for="alert-content" class="ui-label">Message</label>
      <textarea id="alert-content" v-model="newAlert.contenu" rows="3" required class="ui-input"></textarea>
    </div>
    <div>
      <label for="alert-end" class="ui-label">Affichée jusqu'au</label>
      <input id="alert-end" v-model="newAlert.dateFin" type="date" required class="ui-input" />
    </div>
    <button type="submit" class="ui-btn ui-btn-primary w-full">
      <Icon name="ph:megaphone" aria-hidden="true" />
      Publier l'alerte
    </button>
  </form>
</template>

<script>
export default {
  emits: ["new-alert"],
  data() {
    return { newAlert: { titre: "", contenu: "", dateFin: "" } };
  },
  methods: {
    submitAlert() {
      this.$emit("new-alert", { ...this.newAlert });
      this.newAlert = { titre: "", contenu: "", dateFin: "" };
    },
  },
};
</script>
