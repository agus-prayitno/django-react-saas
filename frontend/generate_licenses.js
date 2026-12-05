const checker = require('license-checker');
const fs = require('fs');

checker.init({
  start: '.',
  dependencies: true,
  production: true
}, function (err, packages) {
  if (err) {
    // Handle error
  } else {
    // The sorted package data as an Object
    fs.writeFileSync('licenses.json', JSON.stringify(packages, null, 2));
    generateHtml(packages);
  }
});

function encode(str) {
  return str.replace(/[\u00A0-\u9999<>\&]/gim, function(i) {
    return '&#' + i.charCodeAt(0) + ';';
  });
}

function generateHtml(packages) {
  let html = `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, shrink-to-fit=no"
    />
    <meta name="theme-color" content="#000000" />
    <title>Licenses</title>
  </head>

<body>
  `;

  for (const key of Object.keys(packages)) {
    const licenseFile = packages[key].licenseFile;
    let licenseText = "### SKIPPED, PLEASE ADD LICENSE MANUALLY ###";
    if (licenseFile === undefined || licenseFile.match(/license/i) === null) {
      console.log(`Skipped ${key}...`);
    } else {
      licenseText = encode(fs.readFileSync(licenseFile, 'utf-8'));
    }

    html += `
<div>
    <h2><a href="${packages[key].repository}">${key}</a></h2>
    <pre>
${licenseText}
    </pre>
</div>
    `;
  }

  html += `
</body>
</html>
  `;

  fs.writeFileSync('licenses.html', html);
}