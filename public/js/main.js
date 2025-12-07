document.addEventListener('DOMContentLoaded', () => {
  const claimButtons = document.querySelectorAll('.claimBtn');
  claimButtons.forEach(btn => {
    btn.addEventListener('click', () => alert('Claim request sent!'));
  });
});




