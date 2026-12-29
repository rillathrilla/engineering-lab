const speedSlider = document.getElementById('speed');

function printSpeed() {
    console.log(`Current speed: ${speedSlider.value} km/h`);
}

speedSlider.addEventListener('input', printSpeed);
