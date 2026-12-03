document.addEventListener("DOMContentLoaded", () => {
  // Custom tour temple selection toggles
  const templeButtons = document.querySelectorAll(".temple-choice");
  templeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const isSelected = btn.classList.toggle("selected");
      btn.setAttribute("aria-pressed", String(isSelected));
      const box = btn.querySelector(".temple-checkbox");
      if (box) {
        box.textContent = isSelected ? "✓" : "";
      }
    });
  });

  // Booking modal logic
  const modal = document.getElementById("bookingModal");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const modalDoneBtn = document.getElementById("modalDoneBtn");
  const bookingForm = document.getElementById("bookingForm");
  const bookingExperience = document.getElementById("bookingExperience");
  const modalSuccess = document.getElementById("modalSuccess");
  const planCustomTripBtn = document.getElementById("planCustomTripBtn");

  function openModal(experienceLabel) {
    bookingExperience.value = experienceLabel;
    bookingForm.hidden = false;
    modalSuccess.hidden = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  document.querySelectorAll("[data-book]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openModal(btn.getAttribute("data-book") || "General Booking");
    });
  });

  if (planCustomTripBtn) {
    planCustomTripBtn.addEventListener("click", () => {
      const selected = Array.from(document.querySelectorAll(".temple-choice.selected"))
        .map((el) => el.getAttribute("data-temple"))
        .filter(Boolean);
      const label =
        selected.length > 0
          ? `Custom Tour (${selected.join(", ")})`
          : "Custom Tour — Kanchipuram";
      openModal(label);
    });
  }

  modalCloseBtn?.addEventListener("click", closeModal);
  modalDoneBtn?.addEventListener("click", closeModal);

  modal?.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) {
      closeModal();
    }
  });

  bookingForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    bookingForm.hidden = true;
    modalSuccess.hidden = false;
  });
});
