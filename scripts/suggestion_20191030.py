from interaction.models import Suggestion

def find_suggestion(text):
  obj = Suggestion.objects.get(suggestion=text)
  return obj

def update_suggestion(old_text, new_text):
  obj = find_suggestion(old_text)
  print(F'Before: [{obj.id}] {obj.suggestion}')
  obj.suggestion = new_text
  obj.save()
  print(F'After:  [{obj.id}] {obj.suggestion}')

def update_suggestion_text(id, new_text):
  obj = Suggestion.objects.get(id=id)
  print(F'Before: [{obj.id}] {obj.suggestion}')
  obj.suggestion = new_text
  obj.save()
  print(F'After:  [{obj.id}] {obj.suggestion}')

def delete_suggestion(id=None, text=None):
  if id is not None:
    obj = Suggestion.objects.get(id=id)
  elif text is not None:
    obj = Suggestion.objects.get(suggestion=text)
  else:
    obj = None
  if obj is not None:
    print(F'Deleting suggestion: [{obj.id}] {obj.suggestion}')
    obj.delete()

def create_suggestion(lang, text):
  obj = Suggestion.objects.create(language=lang, suggestion=text)
  print(F'Created suggestion: [{obj.id}] {obj.suggestion}')


print('Updating suggestion text....')
update_suggestion('チームの目標はあなたのキャリアにとってどんな意味がありかすか？', 'チームの目標はあなたのキャリアにとってどんな意味がありますか？')
print('Update is completed.\n')
